# AquaSun – Wiring

## ESP32 pin map

| Signal | ESP32 GPIO | Notes |
|---|---|---|
| LDR 1 module AO | GPIO34 | ADC1_CH6, input-only. ADC2 pins don't work while Wi-Fi is on. |
| LDR 2 module AO | GPIO35 | ADC1_CH7, input-only |
| Servo signal | GPIO18 | LEDC PWM, 50 Hz, 500–2400 µs |
| INA226 SDA | GPIO21 | 400 kHz I2C |
| INA226 SCL | GPIO22 | |
| Status LED | GPIO2 | On-board LED: on = Wi-Fi connected |

Avoided: GPIO0/2/5/12/15 (boot strapping) for peripherals, GPIO6–11 (flash).
GPIO2 is used only for the on-board LED, which does not affect booting.

## Connection table

| From | To | Notes |
|---|---|---|
| LDR1 VCC, LDR2 VCC | ESP32 **3V3** | Keeps AO ≤ 3.3 V. If powered from 5 V, add a 10 kΩ/20 kΩ divider on each AO. |
| LDR1 GND, LDR2 GND | GND | |
| LDR1 AO / LDR2 AO | GPIO34 / GPIO35 | Use the analog output (AO), not DO |
| INA226 VCC | ESP32 **3V3** | Module I2C pull-ups go to VCC → 3.3 V logic |
| INA226 GND | GND | |
| INA226 SDA / SCL | GPIO21 / GPIO22 | |
| INA226 A0, A1 | GND (default on most modules) | Address 0x40 |
| Servo V+ (red) | **separate 5 V supply** | Never from the ESP32 3V3 pin |
| Servo GND (brown) | 5 V supply GND **and** ESP32 GND | Common ground is required for the signal |
| Servo signal (orange) | GPIO18 | |
| 470–1000 µF capacitor | across servo 5 V / GND | Absorbs servo current spikes |

## INA226 measurement topology (panel output, high side)

```
 Solar panel (+) ──► INA226 IN+ ──[shunt]── IN- ──► Charger IN+ ──► Battery (+)
                                             │
                                  INA226 VBUS ┘  (tie VBUS to IN-, many modules do this on-board)

 Solar panel (−) ─────────── common GND ─────────► Charger IN− / Battery (−) / ESP32 GND
```

* The INA226 measures **panel output** (voltage at the charger input, current
  into the charger). It does **not** measure battery charge current: the
  charger converts voltage and current, and has its own losses. The dashboard
  labels the readings as panel output.
* Bus voltage limit: 36 V. Common-mode on IN+/IN−: 0–36 V.
* Shunt full scale is ±81.92 mV. With the common **R100 (0.1 Ω)** shunt the
  maximum current is **0.82 A**. If the panel's short-circuit current (Isc) is
  higher, replace the shunt (e.g. R010 = 0.01 Ω → 8.2 A) and update
  `INA226_SHUNT_OHM` and `INA226_MAX_CURRENT_A` in `include/config.h`.

## Power

```
 Battery ──► 5 V boost/buck ──► Servo V+ (with capacitor)
                         └────► ESP32 VIN (5 V)  — or power the ESP32 via USB
```

* An SG90 draws up to ~650 mA at stall: the ESP32's 3V3 regulator cannot
  supply this.
* A TP4056-type charger (1S Li-ion) needs about 4.5–6 V input, so the panel's
  nominal voltage must suit the charger. Check your panel's Voc against the
  charger's maximum input voltage.
* Connect all grounds together: panel (−), charger, battery (−), 5 V supply,
  servo, INA226, ESP32.

## Assumptions to verify on your hardware

| Item | Assumed | Where to change |
|---|---|---|
| Panel | ~6 V, ≤ 0.8 A Isc | — |
| INA226 shunt | R100 = 0.1 Ω | `INA226_SHUNT_OHM` |
| Max current | 0.8 A | `INA226_MAX_CURRENT_A` |
| INA226 address | 0x40 | `INA226_ADDRESS` |
| Servo | SG90/MG90S, 500–2400 µs | `SERVO_PULSE_MIN_US/MAX_US` |
| LDR modules | 4-pin with AO, output falls when brighter | `ldr_inverted` (dashboard) |
