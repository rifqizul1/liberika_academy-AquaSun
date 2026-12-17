# AquaSun – Smart Solar Tracking & IoT Energy Monitoring

An ESP32 turns a solar panel toward the brighter of two LDRs with a servo,
measures the panel's output with an INA226, and streams telemetry to a
FastAPI + SQLite backend. A responsive React dashboard shows live values,
charts, energy statistics, history with CSV export, and remote settings.

```
LDR1 + LDR2 ─► ESP32 ─► servo           (tracking, runs without the network)
Panel ─► INA226 ─► ESP32 ─► Wi-Fi ─► Backend (FastAPI) ─► SQLite
                                         └─► WebSocket/REST ─► Dashboard
```

## Repository layout

```
AquaSun/
├── platformio.ini            ESP32 firmware project (PlatformIO, Arduino)
├── include/config.h          compile-time config: pins, INA226 shunt, keys
├── src/                      firmware: tracker, energy monitor, Wi-Fi, telemetry
├── backend/                  FastAPI app (app/), tests, main.py
├── frontend/                 React + TypeScript + Tailwind + Recharts dashboard
├── database/schema.sql       SQLite schema (applied automatically)
└── docs/                     architecture, wiring, setup, testing
```

## Quick start

1. **Wire the hardware:** see [docs/wiring_diagram.md](docs/wiring_diagram.md).
   Check the INA226 shunt resistor marking first.
2. **Start the backend and dashboard:**
   ```bash
   cd frontend && npm install && npm run build
   cd ../backend && python -m venv .venv && .venv/bin/pip install -r requirements.txt
   AQUASUN_DEVICE_KEY=secret AQUASUN_ADMIN_TOKEN=admin .venv/bin/python main.py
   ```
   Open `http://<server-ip>:8000`.
3. **Flash the firmware:** set `DEVICE_KEY` (= `secret`) and the INA226 values in
   `include/config.h`, then run `pio run -t upload`.
4. **Connect to Wi-Fi:** join the `AquaSun-Setup` access point, choose your
   network, and enter the backend URL `http://<server-ip>:8000`.
5. **Calibrate tracking** in the dashboard under **Settings**
   (LDR polarity, servo direction).

Full details: [docs/setup_guide.md](docs/setup_guide.md).
Tests and troubleshooting: [docs/testing.md](docs/testing.md).
Design and data flow: [docs/system_architecture.md](docs/system_architecture.md).

## Key properties

* **Non-blocking control loop:** tracking and sampling run on core 1, all
  networking on core 0.
* **Real elapsed-time energy integration:** trapezoidal integration using the
  64-bit `esp_timer`. Gaps where the sensor was offline are never filled in.
* **Honest data:** the sensor offline means `null` values ("—" in the UI), not
  zeros. Stale data is marked as stale.
* **Reboot-safe statistics:** the device sends an energy counter plus a boot ID,
  and the backend stores per-sample deltas. Daily, weekly and monthly totals
  survive reboots and Wi-Fi outages.
* **Panel-output measurement:** the INA226 sits between the panel and the
  charger, so readings are panel output, not battery charge current.

## API summary

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/telemetry` | Device ingest (`X-Device-Key`); response carries the config |
| GET | `/api/latest` | Latest and previous sample, online state |
| GET | `/api/series?range=1h\|6h\|24h\|7d` | Bucketed chart data |
| GET | `/api/stats` | Energy today/week/month/total, today's peak/averages |
| GET | `/api/history?start&end&page&page_size` | Paginated history |
| GET | `/api/history.csv?start&end` | CSV export |
| GET/PUT | `/api/config` | Remote settings (PUT needs `X-Admin-Token`) |
| WS | `/ws` | Live telemetry and config events |
| GET | ESP32 `:8080/status` | Local device status (no backend needed) |
