"""SQLite storage and queries. Timestamps are epoch milliseconds (UTC)."""

import json
import sqlite3
import time
from collections.abc import Iterator
from pathlib import Path

from .models import DeviceConfig, TelemetryIn

SCHEMA_PATH = Path(__file__).resolve().parents[2] / "database" / "schema.sql"

COLUMNS = (
    "id", "device_id", "ts", "device_time", "boot_id", "uptime_ms", "voltage", "current",
    "power", "shunt_voltage_mv", "energy_wh", "energy_delta_wh", "ldr_1", "ldr_2", "ldr_diff",
    "servo_angle", "tracking_direction", "tracking_status", "wifi_connected", "rssi",
    "ina226_status", "config_version", "firmware_version",
)
BOOL_COLUMNS = ("tracking_status", "wifi_connected", "ina226_status")


def connect(path: str) -> sqlite3.Connection:
    conn = sqlite3.connect(path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.executescript(SCHEMA_PATH.read_text())
    return conn


def now_ms() -> int:
    return int(time.time() * 1000)


def row_to_dict(row: sqlite3.Row | None) -> dict | None:
    if row is None:
        return None
    d = dict(row)
    for c in BOOL_COLUMNS:
        d[c] = bool(d[c])
    return d


def insert_telemetry(conn: sqlite3.Connection, t: TelemetryIn, ts: int) -> dict:
    prev = conn.execute(
        "SELECT boot_id, energy_wh FROM telemetry WHERE device_id = ? ORDER BY ts DESC, id DESC LIMIT 1",
        (t.device_id,),
    ).fetchone()
    if prev is None:
        # First sample ever: we cannot know when the counter's energy was produced.
        delta = 0.0
    elif prev["boot_id"] != t.boot_id:
        # Device rebooted: counter restarted from 0, all of it is new energy.
        delta = t.energy_wh
    else:
        delta = t.energy_wh - prev["energy_wh"]

    values = {
        **t.model_dump(exclude={"device_time"}),
        "device_time": t.device_time.isoformat() if t.device_time else None,
        "ts": ts,
        "energy_delta_wh": delta,
    }
    cols = [c for c in COLUMNS if c != "id"]
    cur = conn.execute(
        f"INSERT INTO telemetry ({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))})",
        [values[c] for c in cols],
    )
    conn.commit()
    return {"id": cur.lastrowid, **{c: values[c] for c in cols}}


def latest(conn: sqlite3.Connection, device_id: str, n: int = 2) -> list[dict]:
    rows = conn.execute(
        "SELECT * FROM telemetry WHERE device_id = ? ORDER BY ts DESC, id DESC LIMIT ?",
        (device_id, n),
    ).fetchall()
    return [row_to_dict(r) for r in rows]


def series(conn: sqlite3.Connection, device_id: str, since: int, bucket_ms: int) -> list[dict]:
    rows = conn.execute(
        """SELECT (ts / :b) * :b AS t,
                  AVG(voltage) AS voltage, AVG(current) AS current, AVG(power) AS power,
                  SUM(energy_delta_wh) AS energy_delta_wh
           FROM telemetry WHERE device_id = :d AND ts >= :s
           GROUP BY t ORDER BY t""",
        {"b": bucket_ms, "d": device_id, "s": since},
    ).fetchall()
    out, cumulative = [], 0.0
    for r in rows:
        cumulative += r["energy_delta_wh"] or 0.0
        out.append({"t": r["t"], "voltage": r["voltage"], "current": r["current"],
                    "power": r["power"], "energy_wh": cumulative})
    return out


def energy_since(conn: sqlite3.Connection, device_id: str, since: int) -> float:
    row = conn.execute(
        "SELECT COALESCE(SUM(energy_delta_wh), 0) FROM telemetry WHERE device_id = ? AND ts >= ?",
        (device_id, since),
    ).fetchone()
    return row[0]


def electrical_stats(conn: sqlite3.Connection, device_id: str, since: int) -> dict:
    # AVG/MAX ignore NULL rows (sensor offline), so offline periods don't drag averages to 0.
    row = conn.execute(
        """SELECT MAX(power) AS peak_power, AVG(power) AS avg_power,
                  AVG(voltage) AS avg_voltage, AVG(current) AS avg_current,
                  COUNT(power) AS samples
           FROM telemetry WHERE device_id = ? AND ts >= ?""",
        (device_id, since),
    ).fetchone()
    return dict(row)


def _range_where(device_id: str, start: int | None, end: int | None) -> tuple[str, list]:
    where, args = ["device_id = ?"], [device_id]
    if start is not None:
        where.append("ts >= ?")
        args.append(start)
    if end is not None:
        where.append("ts <= ?")
        args.append(end)
    return " AND ".join(where), args


def history(conn, device_id: str, start: int | None, end: int | None,
            page: int, page_size: int) -> tuple[list[dict], int]:
    where, args = _range_where(device_id, start, end)
    total = conn.execute(f"SELECT COUNT(*) FROM telemetry WHERE {where}", args).fetchone()[0]
    rows = conn.execute(
        f"SELECT * FROM telemetry WHERE {where} ORDER BY ts DESC, id DESC LIMIT ? OFFSET ?",
        [*args, page_size, (page - 1) * page_size],
    ).fetchall()
    return [row_to_dict(r) for r in rows], total


def iter_history(db_path: str, device_id: str, start: int | None, end: int | None) -> Iterator[dict]:
    """Streams rows oldest-first on its own connection (runs in a worker thread)."""
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    try:
        where, args = _range_where(device_id, start, end)
        for r in conn.execute(f"SELECT * FROM telemetry WHERE {where} ORDER BY ts, id", args):
            yield row_to_dict(r)
    finally:
        conn.close()


def get_config(conn: sqlite3.Connection, device_id: str) -> tuple[int, DeviceConfig | None]:
    row = conn.execute(
        "SELECT version, config_json FROM device_config WHERE device_id = ?", (device_id,)
    ).fetchone()
    if row is None:
        return 0, None
    return row["version"], DeviceConfig.model_validate(json.loads(row["config_json"]))


def put_config(conn: sqlite3.Connection, device_id: str, cfg: DeviceConfig) -> int:
    # Epoch seconds (fits the device's uint32): stays unique even if the
    # database is reset while the device still holds an older version in NVS.
    prev, _ = get_config(conn, device_id)
    version = max(prev + 1, now_ms() // 1000)
    conn.execute(
        """INSERT INTO device_config (device_id, version, config_json, updated_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(device_id) DO UPDATE SET version = excluded.version,
               config_json = excluded.config_json, updated_at = excluded.updated_at""",
        (device_id, version, cfg.model_dump_json(), now_ms()),
    )
    conn.commit()
    return version
