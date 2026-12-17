# AquaSun – Setup Guide

## 1. Backend + dashboard (on a PC or Raspberry Pi in the same LAN)

Requirements: Python 3.11+, Node.js 20+.

```bash
# Build the dashboard once (served by the backend afterwards)
cd frontend
npm install
npm run build

# Start the backend
cd ../backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt

export AQUASUN_DEVICE_KEY="pick-a-long-random-string"   # must match DEVICE_KEY in firmware
export AQUASUN_ADMIN_TOKEN="another-secret"             # required to change settings
python main.py                                          # listens on 0.0.0.0:8000
```

Open `http://<server-ip>:8000` from any device in the network. Find the server
IP with `ip addr` (Linux), `ipconfig` (Windows) or in your router.
Give the server a fixed IP (DHCP reservation) so the ESP32 can always reach it.

Allow incoming TCP port 8000 in the server's firewall if needed.

| Environment variable | Default | Meaning |
|---|---|---|
| `AQUASUN_DEVICE_KEY` | `change-me-device-key` | Shared secret with the ESP32 |
| `AQUASUN_ADMIN_TOKEN` | *(empty = no protection)* | Token for saving settings |
| `AQUASUN_DB` | `aquasun.db` | SQLite file path |
| `AQUASUN_DEVICE_ID` | `aquasun_001` | Device shown in the dashboard |
| `AQUASUN_HOST` / `AQUASUN_PORT` | `0.0.0.0` / `8000` | Listen address |

### Dashboard development mode

```bash
cd frontend && npm run dev    # http://localhost:5173, proxies /api and /ws to :8000
```

### Run as a service (Linux, optional)

```ini
# /etc/systemd/system/aquasun.service
[Unit]
Description=AquaSun backend
After=network-online.target

[Service]
WorkingDirectory=/home/pi/AquaSun/backend
Environment=AQUASUN_DEVICE_KEY=...
Environment=AQUASUN_ADMIN_TOKEN=...
ExecStart=/home/pi/AquaSun/backend/.venv/bin/python main.py
Restart=always

[Install]
WantedBy=multi-user.target
```

`sudo systemctl enable --now aquasun`

## 2. Firmware (PlatformIO)

1. Open the project root folder in VS Code with PlatformIO.
2. Edit `include/config.h`:
   * `DEVICE_KEY` → same value as `AQUASUN_DEVICE_KEY`.
   * `DEFAULT_BACKEND_URL` → `http://<server-ip>:8000` (can also be set in the portal).
   * `INA226_SHUNT_OHM`, `INA226_MAX_CURRENT_A` → **check the shunt marking on your module**.
   * `WIFI_PORTAL_PASSWORD` → your own (8+ characters).
3. Build and upload: `pio run -t upload`, then `pio device monitor` (115200 baud).

## 3. First boot: Wi-Fi setup portal

1. With no saved network, the ESP32 opens the access point **AquaSun-Setup**.
2. Connect to it from a phone (password from `WIFI_PORTAL_PASSWORD`). The
   captive page opens automatically, or browse to `http://192.168.4.1`.
3. Choose **Configure WiFi**, select your network, enter the password and the
   **Backend URL**, then save.
4. The ESP32 connects and starts sending telemetry. The on-board LED stays on
   while connected.

The portal reopens automatically if the saved network has been unreachable
for 3 minutes (for example after changing your router), and closes again after
3 minutes so the device keeps retrying the saved network.

## 4. Calibrate tracking (dashboard → Settings)

1. Watch `ldr1`/`ldr2` in the serial monitor or on the dashboard.
2. Shine a light on LDR 1: its value must **increase**. If it decreases,
   toggle **LDR polarity inverted**.
3. With tracking enabled, the panel must turn **toward** the lit LDR. If it
   turns away, toggle **Servo direction reversed**.
4. Increase **LDR tolerance** if the servo jitters in even light; decrease it
   if tracking is too coarse.
5. Set servo min/max angles to the mechanical limits of your mount.

## 5. Local status endpoint

`http://<esp32-ip>:8080/status` returns live readings, energy since boot,
peak/average values, raw ADC values, settings, backend URL and upload
counters. This is useful when the backend is down.
