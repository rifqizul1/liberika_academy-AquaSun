-- AquaSun SQLite schema. Applied automatically by the backend on startup
-- (idempotent). Timestamps are Unix epoch milliseconds, UTC.

PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS telemetry (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id          TEXT    NOT NULL,
    ts                 INTEGER NOT NULL,   -- backend receive time (authoritative)
    device_time        TEXT,               -- device NTP time if synced, else NULL
    boot_id            INTEGER NOT NULL,   -- random per device boot
    uptime_ms          INTEGER NOT NULL,
    voltage            REAL,               -- NULL when INA226 offline
    current            REAL,
    power              REAL,
    shunt_voltage_mv   REAL,
    energy_wh          REAL    NOT NULL,   -- device counter since boot (boot_id)
    energy_delta_wh    REAL    NOT NULL,   -- energy since previous row (computed by backend)
    ldr_1              INTEGER NOT NULL,
    ldr_2              INTEGER NOT NULL,
    ldr_diff           INTEGER NOT NULL,
    servo_angle        INTEGER NOT NULL,
    tracking_direction TEXT    NOT NULL,
    tracking_status    INTEGER NOT NULL,
    wifi_connected     INTEGER NOT NULL,
    rssi               INTEGER,
    ina226_status      INTEGER NOT NULL,
    config_version     INTEGER NOT NULL,
    firmware_version   TEXT
);

CREATE INDEX IF NOT EXISTS idx_telemetry_device_ts ON telemetry (device_id, ts);

-- Remote-configurable settings. The device receives the config in the
-- response to each telemetry POST and applies it when version changes.
CREATE TABLE IF NOT EXISTS device_config (
    device_id   TEXT PRIMARY KEY,
    version     INTEGER NOT NULL,
    config_json TEXT    NOT NULL,
    updated_at  INTEGER NOT NULL
);
