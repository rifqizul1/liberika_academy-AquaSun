"""AquaSun backend: telemetry ingest, history, stats, config, WebSocket, dashboard."""

import csv
import hmac
import io
import logging
import os
from collections.abc import Iterator
from datetime import datetime, timedelta
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from . import db
from .models import DeviceConfig, TelemetryIn

log = logging.getLogger("aquasun")

RANGES = {  # range -> (duration, bucket) ; ~360 points per chart
    "1h": (timedelta(hours=1), 10_000),
    "6h": (timedelta(hours=6), 60_000),
    "24h": (timedelta(hours=24), 240_000),
    "7d": (timedelta(days=7), 1_800_000),
}
CSV_FIELDS = ("timestamp", "voltage", "current", "power", "energy_delta_wh", "energy_wh",
              "shunt_voltage_mv", "ldr_1", "ldr_2", "ldr_diff", "servo_angle",
              "tracking_direction", "ina226_status", "rssi", "boot_id", "uptime_ms")


def iso(ms: int) -> str:
    return datetime.fromtimestamp(ms / 1000).astimezone().isoformat(timespec="seconds")


def to_ms(dt: datetime | None) -> int | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.astimezone()  # naive -> server local time
    return int(dt.timestamp() * 1000)


class Hub:
    """Fan-out of live messages to connected dashboards."""

    def __init__(self):
        self.clients: set[WebSocket] = set()

    async def broadcast(self, message: dict):
        for ws in list(self.clients):
            try:
                await ws.send_json(message)
            except Exception:
                self.clients.discard(ws)


def create_app(db_path: str | None = None, device_key: str | None = None,
               admin_token: str | None = None, static_dir: str | None = None) -> FastAPI:
    db_path = db_path or os.environ.get("AQUASUN_DB", "aquasun.db")
    device_key = device_key or os.environ.get("AQUASUN_DEVICE_KEY", "change-me-device-key")
    admin_token = admin_token if admin_token is not None else os.environ.get("AQUASUN_ADMIN_TOKEN", "")
    default_device = os.environ.get("AQUASUN_DEVICE_ID", "aquasun_001")
    static_path = Path(static_dir or os.environ.get(
        "AQUASUN_STATIC", Path(__file__).resolve().parents[2] / "frontend" / "dist"))

    if device_key == "change-me-device-key":
        log.warning("AQUASUN_DEVICE_KEY is the default value; change it here and in include/config.h")
    if not admin_token:
        log.warning("AQUASUN_ADMIN_TOKEN not set: anyone on the network can change device settings")

    # Single connection used only from the event-loop thread (all endpoints
    # touching it are async); CSV export streams on its own connection.
    conn = db.connect(db_path)
    hub = Hub()
    app = FastAPI(title="AquaSun API")

    def require_device(x_device_key: str = Header(default="")):
        if not hmac.compare_digest(x_device_key.encode(), device_key.encode()):
            raise HTTPException(401, "invalid device key")

    def require_admin(x_admin_token: str = Header(default="")):
        if admin_token and not hmac.compare_digest(x_admin_token.encode(), admin_token.encode()):
            raise HTTPException(401, "invalid admin token")

    def stale_after_ms(device_id: str) -> int:
        _, cfg = db.get_config(conn, device_id)
        interval = (cfg or DeviceConfig()).telemetry_interval_ms
        return max(3 * interval, 15_000)

    def with_iso(row: dict | None) -> dict | None:
        return None if row is None else {**row, "timestamp": iso(row["ts"])}

    # ---------------- device ----------------
    @app.post("/api/telemetry", dependencies=[Depends(require_device)])
    async def ingest(t: TelemetryIn):
        row = db.insert_telemetry(conn, t, db.now_ms())
        await hub.broadcast({"type": "telemetry", "data": with_iso(row)})
        version, cfg = db.get_config(conn, t.device_id)
        return {"config_version": version, "config": cfg.model_dump() if cfg else None}

    # ---------------- dashboard ----------------
    @app.get("/api/latest")
    async def latest(device_id: str = default_device):
        rows = db.latest(conn, device_id, 2)
        current = rows[0] if rows else None
        online = current is not None and db.now_ms() - current["ts"] <= stale_after_ms(device_id)
        return {
            "device_id": device_id,
            "online": online,
            "stale_after_ms": stale_after_ms(device_id),
            "server_time": iso(db.now_ms()),
            "latest": with_iso(current),
            "previous": with_iso(rows[1]) if len(rows) > 1 else None,
        }

    @app.get("/api/series")
    async def series(range: Literal["1h", "6h", "24h", "7d"] = "1h", device_id: str = default_device):
        duration, bucket = RANGES[range]
        since = db.now_ms() - int(duration.total_seconds() * 1000)
        return {"range": range, "bucket_ms": bucket, "since": since,
                "points": db.series(conn, device_id, since, bucket)}

    @app.get("/api/stats")
    async def stats(device_id: str = default_device):
        now = datetime.now().astimezone()  # server local time defines "today"
        today = now.replace(hour=0, minute=0, second=0, microsecond=0)
        week = today - timedelta(days=today.weekday())
        month = today.replace(day=1)
        return {
            "timezone": str(now.tzinfo),
            "energy_today_wh": db.energy_since(conn, device_id, to_ms(today)),
            "energy_week_wh": db.energy_since(conn, device_id, to_ms(week)),
            "energy_month_wh": db.energy_since(conn, device_id, to_ms(month)),
            "energy_total_wh": db.energy_since(conn, device_id, 0),
            "today": db.electrical_stats(conn, device_id, to_ms(today)),
        }

    @app.get("/api/history")
    async def history(start: datetime | None = None, end: datetime | None = None,
                page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=500),
                device_id: str = default_device):
        rows, total = db.history(conn, device_id, to_ms(start), to_ms(end), page, page_size)
        return {"total": total, "page": page, "page_size": page_size,
                "rows": [with_iso(r) for r in rows]}

    @app.get("/api/history.csv")
    def history_csv(start: datetime | None = None, end: datetime | None = None,
                    device_id: str = default_device):
        def generate() -> Iterator[str]:
            buf = io.StringIO()
            writer = csv.DictWriter(buf, fieldnames=CSV_FIELDS, extrasaction="ignore")
            writer.writeheader()
            for row in db.iter_history(db_path, device_id, to_ms(start), to_ms(end)):
                writer.writerow({**row, "timestamp": iso(row["ts"])})
                if buf.tell() > 64_000:
                    yield buf.getvalue()
                    buf.seek(0)
                    buf.truncate()
            yield buf.getvalue()

        name = f"aquasun_{device_id}_{datetime.now():%Y%m%d_%H%M%S}.csv"
        return StreamingResponse(generate(), media_type="text/csv",
                                 headers={"Content-Disposition": f'attachment; filename="{name}"'})

    @app.get("/api/config")
    async def get_config(device_id: str = default_device):
        version, cfg = db.get_config(conn, device_id)
        rows = db.latest(conn, device_id, 1)
        return {
            "config_version": version,
            "config": (cfg or DeviceConfig()).model_dump(),
            "is_default": cfg is None,
            "device_config_version": rows[0]["config_version"] if rows else None,
            "admin_token_required": bool(admin_token),
        }

    @app.put("/api/config", dependencies=[Depends(require_admin)])
    async def put_config(cfg: DeviceConfig, device_id: str = default_device):
        version = db.put_config(conn, device_id, cfg)
        await hub.broadcast({"type": "config", "data": {"config_version": version}})
        return {"config_version": version, "config": cfg.model_dump()}

    @app.websocket("/ws")
    async def ws(websocket: WebSocket):
        await websocket.accept()
        hub.clients.add(websocket)
        try:
            while True:
                await websocket.receive_text()  # keepalive pings from client
        except WebSocketDisconnect:
            pass
        finally:
            hub.clients.discard(websocket)

    # ---------------- dashboard static files (production build) ----------------
    if static_path.is_dir():
        app.mount("/assets", StaticFiles(directory=static_path / "assets"), name="assets")

        @app.get("/{path:path}", include_in_schema=False)
        def spa(path: str):
            file = (static_path / path).resolve()
            if path and file.is_file() and static_path.resolve() in file.parents:
                return FileResponse(file)
            return FileResponse(static_path / "index.html")

    return app
