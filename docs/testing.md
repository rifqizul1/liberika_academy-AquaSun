# AquaSun – Testing & Troubleshooting

## Automated tests

```bash
cd backend && .venv/bin/pip install -r requirements-dev.txt && .venv/bin/python -m pytest -q
```

These cover device-key auth, input validation, energy deltas across reboots,
exclusion of offline-sensor samples from statistics, config versioning and
admin auth, history pagination, CSV export and WebSocket push.

Firmware: `pio run` must build without errors.

## Hardware test procedures

### LDR and servo
1. Serial monitor: `ldr1`/`ldr2` change when each sensor is covered or lit.
2. Cover both: `diff` stays within the tolerance and `dir:hold`.
3. Light LDR 1: `dir:toward_ldr1` and the panel turns toward it, one step
   every update interval, stopping at max/min angle (`dir:limit`).
4. Disable tracking in Settings: the servo holds and `dir:disabled` is shown.

### INA226 vs multimeter
1. Measure the input bus voltage at INA226 IN−/VBUS with a multimeter; compare with `V`.
   Expect within ±1 % + 10 mV.
2. Put the multimeter (A range) in series with the combined input line (between
   the joined diodes D1/D2 and INA226 IN+); compare with `mA`.
   If it is off by a constant factor, the configured shunt value is wrong.
3. Check `W ≈ V × A` on the dashboard (the firmware computes it this way).
4. Unplug the INA226 module: within 200 ms the dashboard shows "Not responding"
   and the values show "—". Plug it back in: it recovers within 5 s.

### Two sources: solar panel + DC generator
1. Cover the panel and keep the generator still: current ≈ 0 mA.
2. Light the panel only: current rises (panel contribution).
3. Cover the panel and turn the generator: current rises; turn it in the other
   direction: current is still positive (the bridge rectifier works).
4. Both at once: the current is about the larger of the two or their sum,
   depending on which source has the higher voltage (diode-OR); it never goes
   negative while the INA226 sits before the charger.
5. With the panel lit and the generator still, the generator shaft must not
   start turning by itself (D2 blocks the panel from driving it as a motor).
6. Spin the generator as fast as it will ever run and check with a multimeter
   that the input bus stays below the charger's maximum input voltage and 36 V.

### Energy accumulation
1. Use a steady load/light so power is constant (e.g. P = 1.00 W).
2. After 30 minutes, `Device counter since boot` should be about P × 0.5 h = 0.50 Wh.
3. The backend "Today" total increases by the same amount (minus the very
   first sample, which counts as 0).
4. Reboot the ESP32: the device counter restarts from 0, and the "Today" total
   keeps increasing without a jump.

### Wi-Fi disconnect / reconnect
1. Turn off the router for 1 minute: tracking continues (servo still moves),
   the dashboard marks the device **Offline** after 3 telemetry intervals.
2. Turn the router on: the device reconnects automatically. Energy produced
   during the outage appears in the next delta.
3. Keep the router off for over 3 minutes: the AquaSun-Setup portal appears.

### Dashboard
* Real-time: values update every telemetry interval without a page reload.
  Stop the backend: the header shows the link reconnecting. Start it again: it recovers.
* History: filter by date/time, page through results, export CSV and open it in a spreadsheet.
* Mobile: open the dashboard on a phone. All pages should work at 360 px width.

## Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| `[NET] POST failed: -1 connection refused` | Wrong backend URL/IP, backend not running, firewall blocking port 8000 |
| `POST failed: 401` | `DEVICE_KEY` ≠ `AQUASUN_DEVICE_KEY` |
| `POST failed: 422` | Value out of range, e.g. voltage > 40 V. See the backend log for details |
| `[INA226] not found on I2C` | SDA/SCL swapped, no 3V3/GND, wrong address (A0/A1 jumpers) |
| Current reads ~10× off | Shunt value in `config.h` doesn't match the module (R100 vs R010) |
| Current stuck near max / clips | Panel current exceeds `INA226_MAX_CURRENT_A` or the shunt range; use a smaller shunt |
| LDR values fixed at 0 or 4095 | AO not connected / module powered from 5 V without a divider / using the DO pin |
| Servo jitters constantly | Increase LDR tolerance or averaging samples; add a capacitor on the servo supply |
| ESP32 resets when the servo moves | Servo powered from the ESP32 → use a separate 5 V supply with common ground |
| Servo moves away from light | Toggle "Servo direction reversed" |
| Panel follows darkness | Toggle "LDR polarity inverted" |
| Dashboard "Waiting for device to pick up configuration" | Device offline, or it rejected the config (see the serial log `[CFG] rejected`) |
| Charts empty but the device is online | Browser clock very wrong, or the range has no data yet. Try 1h |
| Energy "Today" resets at the wrong time | "Today" uses the server's time zone; set the server's TZ |
