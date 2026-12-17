# AquaSun – System Architecture

## Overview

```
 ┌──────────────── ESP32 DevKit V1 ────────────────┐
 │ Core 1 – Arduino loop() (never blocks)          │
 │   SolarTracker   every servo_update_interval_ms │
 │   EnergyMonitor  every 200 ms (INA226, I2C)     │
 │        └── telemetry_publish(): snapshot copy   │
 │                     (spinlock)                  │
 │ Core 0 – "net" FreeRTOS task                    │
 │   WiFiManager (portal + auto-reconnect)         │
 │   POST /api/telemetry every telemetry_interval  │
 │   applies config from the POST response (NVS)   │
 │   GET :8080/status  (local debug JSON)          │
 └───────────────────────┬─────────────────────────┘
                         │ HTTP POST (JSON)
 ┌───────────── Backend (FastAPI + SQLite) ────────┐
 │ ingest → energy delta → INSERT → WebSocket push │
 │ REST: latest, series, stats, history, CSV, cfg  │
 │ serves the built dashboard (frontend/dist)      │
 └───────────────────────┬─────────────────────────┘
                         │ http://<server>:8000  (LAN)
          React + TypeScript + Tailwind + Recharts
```

The tracking subsystem (LDR → algorithm → servo) runs entirely on the ESP32 and
does not depend on Wi-Fi, the backend, or the INA226. Network calls (HTTP
timeouts up to 3 s, Wi-Fi reconnects, the setup portal) happen on core 0 and
cannot stall the servo loop on core 1.

## Firmware modules

| File | Responsibility |
|---|---|
| `include/config.h` | Compile-time constants: pins, INA226 shunt/Imax, device ID/key, portal |
| `src/settings.*` | Remote-configurable settings, validation, NVS persistence, thread-safe access |
| `src/solar_tracker.*` | LDR averaging, polarity, deadband, incremental servo movement, limits |
| `src/energy_monitor.*` | INA226 init/calibration, reads, failure detection, trapezoidal energy |
| `src/wifi_link.*` | WiFiManager portal (Wi-Fi + backend URL), reconnect, portal fallback |
| `src/telemetry.*` | Network task, JSON telemetry, config pickup, local `/status` |
| `src/main.cpp` | millis()-scheduled control loop, serial debug output |

### Solar tracking algorithm

1. Average `ldr_samples` ADC reads per LDR (12-bit, 0–4095, 11 dB attenuation).
2. Intensity = `4095 − raw` if `ldr_inverted`, else `raw` (bigger = brighter).
3. `diff = ldr1 − ldr2`. If `|diff| ≤ ldr_tolerance` → hold.
4. Otherwise move `servo_step` degrees toward the brighter LDR
   (LDR1 brighter → angle increases, inverted by `servo_reversed`),
   clamped to `[servo_min_angle, servo_max_angle]`.
5. Reported direction: `hold`, `toward_ldr1`, `toward_ldr2`, `limit`, `disabled`.

### Energy measurement

* INA226 calibration from `INA226_SHUNT_OHM` and `INA226_MAX_CURRENT_A`
  (`Current_LSB = Imax / 32768`, `CAL = 0.00512 / (Current_LSB × Rshunt)`,
  computed by the library). 16-sample averaging, 1.1 ms conversions.
* Power = bus voltage × current (signed; the INA226 power register is unsigned).
* |I| < 2 mA → reported as 0 (offset/noise floor).
* Energy: `E += (P_prev + P_now) / 2 × Δt`, with Δt from the 64-bit
  `esp_timer` (actual elapsed time, not the nominal interval).
* A failed read (`isConnected()` false or an I2C error during reads) marks the
  sensor offline, sends `null` electrical values, breaks the integration chain
  (no energy is invented across the gap), and re-initialises the sensor every 5 s.

## Energy accounting in the backend

The device sends `energy_wh`, a counter since boot, and `boot_id`, a random
number chosen at each boot. For every row the backend stores
`energy_delta_wh`:

| Situation | Delta |
|---|---|
| First row ever for the device | 0 (origin of earlier energy unknown) |
| Same `boot_id` as previous row | `energy_wh − previous energy_wh` |
| Different `boot_id` (reboot) | `energy_wh` (counter restarted at 0) |

Daily/weekly/monthly totals are `SUM(energy_delta_wh)`. Because the counter
keeps running on the device, energy produced while Wi-Fi or the backend was
down is still counted once telemetry resumes. Energy produced between a
device's last upload and a reboot is lost (it was never reported).

Peak/average power, voltage and current are SQL aggregates over stored
samples; rows with the sensor offline (NULL) are excluded.

## Telemetry JSON (device → backend)

```json
{
  "device_id": "aquasun_001", "firmware_version": "1.0.0",
  "boot_id": 3141592653, "uptime_ms": 123456, "device_time": "2026-12-16T09:00:00Z",
  "voltage": 6.12, "current": 0.41, "power": 2.51, "shunt_voltage_mv": 41.0,
  "energy_wh": 3.27,
  "ldr_1": 2810, "ldr_2": 2650, "ldr_diff": 160, "servo_angle": 94,
  "tracking_direction": "toward_ldr1", "tracking_status": true,
  "wifi_connected": true, "rssi": -61, "ina226_status": true, "config_version": 0
}
```

* `voltage`, `current`, `power`, `shunt_voltage_mv` are `null` when `ina226_status` is false.
* `device_time` is `null` until NTP has synced. The backend's receive time (`ts`) is authoritative.
* Response: `{"config_version": N, "config": {...} | null}`. The device applies
  the config when `N` differs from its stored version.

## Remote configuration

Config versions are epoch seconds (`max(previous + 1, now)`), so they stay
unique even if the database is reset while the device holds an older version
in NVS. Both backend (`app/models.py`) and firmware (`settings.cpp`) validate
the same bounds; the firmware rejects an invalid or partial config and keeps
its current one.

## Database

SQLite file (`backend/aquasun.db` by default), schema in
`database/schema.sql`, applied on startup. At a 5 s interval the telemetry
table grows by ~17,000 rows/day (~3 MB/day). Chart queries bucket in SQL so
the browser receives about 360 points per chart.

## Security model

* No authentication: the ESP32 posts telemetry without a key and the dashboard
  saves settings without a token. Anyone on the same network can send data
  and change device settings. Input is still validated (ranges, types).
* The system is meant for a trusted LAN. Do not expose port 8000 to the internet without a reverse proxy
  with authentication and HTTPS.
