import pytest
from fastapi.testclient import TestClient

from app import db
from app.main import create_app

KEY = {"X-Device-Key": "k"}


def sample(**kw):
    base = dict(device_id="aquasun_001", boot_id=1, uptime_ms=1000, voltage=6.0, current=0.5,
                power=3.0, shunt_voltage_mv=50.0, energy_wh=0.0, ldr_1=2000, ldr_2=1900,
                ldr_diff=100, servo_angle=90, tracking_direction="hold", tracking_status=True,
                wifi_connected=True, rssi=-60, ina226_status=True, config_version=0)
    return {**base, **kw}


@pytest.fixture
def client(tmp_path):
    app = create_app(db_path=str(tmp_path / "t.db"), device_key="k", admin_token="admin",
                     static_dir=str(tmp_path / "none"))
    return TestClient(app)


def post(client, **kw):
    r = client.post("/api/telemetry", json=sample(**kw), headers=KEY)
    assert r.status_code == 200, r.text
    return r.json()


def test_rejects_bad_device_key(client):
    assert client.post("/api/telemetry", json=sample(), headers={"X-Device-Key": "x"}).status_code == 401


def test_rejects_out_of_range(client):
    r = client.post("/api/telemetry", json=sample(servo_angle=500), headers=KEY)
    assert r.status_code == 422


def test_energy_deltas_across_reboot(client):
    post(client, boot_id=1, energy_wh=5.0)    # first row: unknown origin -> 0
    post(client, boot_id=1, energy_wh=5.5)    # +0.5
    post(client, boot_id=1, energy_wh=6.0)    # +0.5
    post(client, boot_id=2, energy_wh=0.25)   # reboot: +0.25
    post(client, boot_id=2, energy_wh=1.0)    # +0.75
    stats = client.get("/api/stats").json()
    assert stats["energy_today_wh"] == pytest.approx(2.0)
    assert stats["energy_total_wh"] == pytest.approx(2.0)
    pts = client.get("/api/series?range=1h").json()["points"]
    assert pts[-1]["energy_wh"] == pytest.approx(2.0)


def test_offline_sensor_values_are_null_and_excluded(client):
    post(client, power=4.0, voltage=8.0)
    post(client, ina226_status=False, voltage=99 / 3, power=0.0)  # values must be discarded
    latest = client.get("/api/latest").json()
    assert latest["online"] is True
    assert latest["latest"]["voltage"] is None and latest["latest"]["power"] is None
    today = client.get("/api/stats").json()["today"]
    assert today["peak_power"] == 4.0 and today["avg_voltage"] == 8.0 and today["samples"] == 1


def test_config_roundtrip_and_auth(client):
    assert post(client)["config"] is None  # nothing configured yet
    cfg = client.get("/api/config").json()["config"]
    cfg["servo_max_angle"] = 150
    assert client.put("/api/config", json=cfg).status_code == 401
    r = client.put("/api/config", json=cfg, headers={"X-Admin-Token": "admin"})
    assert r.status_code == 200
    resp = post(client)
    assert resp["config_version"] == r.json()["config_version"]
    assert resp["config"]["servo_max_angle"] == 150


def test_config_validation(client):
    cfg = client.get("/api/config").json()["config"]
    bad = {**cfg, "servo_min_angle": 100, "servo_max_angle": 90}
    assert client.put("/api/config", json=bad, headers={"X-Admin-Token": "admin"}).status_code == 422


def test_history_pagination_and_csv(client):
    for i in range(7):
        post(client, energy_wh=i * 0.1, servo_angle=80 + i)
    h = client.get("/api/history?page=2&page_size=3").json()
    assert h["total"] == 7 and len(h["rows"]) == 3
    assert h["rows"][0]["servo_angle"] == 83  # newest first
    csv_text = client.get("/api/history.csv").text
    lines = csv_text.strip().splitlines()
    assert lines[0].startswith("timestamp,voltage") and len(lines) == 8


def test_websocket_receives_telemetry(client):
    with client.websocket_connect("/ws") as ws:
        post(client, servo_angle=101)
        msg = ws.receive_json()
        assert msg["type"] == "telemetry" and msg["data"]["servo_angle"] == 101


def test_series_empty_database(tmp_path):
    conn = db.connect(str(tmp_path / "s.db"))
    assert db.series(conn, "x", 0, 1000) == []
