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

## INA226 measurement topology (combined input: solar panel + DC generator)

AquaSun has two energy sources that charge one battery: the solar panel and a
DC motor used as a **generator** (it produces power when its shaft is turned,
e.g. by a water or wind wheel). A single INA226 sits on the shared charging
line, after both sources are joined and before the charger:

```
 Solar panel (+) ──────────────────►|── D1 ──┐
                                             │  common input bus
 DC generator ──► bridge rectifier ─►|── D2 ──┤
                  (BR1)                       │
                                              ▼
                               INA226 IN+ ──[shunt]── IN- ──► Charger IN+ ──► Battery (+)
                                                       │
                                            INA226 VBUS┘  (tie VBUS to IN-, many modules do this on-board)

 Panel (−) / BR1 (−) ─────── common GND ───────► Charger IN− / Battery (−) / ESP32 GND
```

| Part | Why |
|---|---|
| **BR1** bridge rectifier (Schottky, e.g. 4× 1N5819 or a Schottky bridge) | A DC generator's polarity flips with its rotation direction; the bridge always gives + on the same wire |
| **D1, D2** Schottky diodes (e.g. 1N5819 / SS34) | Join the two sources ("diode-OR"): the panel cannot drive current back into the generator (which would make it spin as a motor), and the generator cannot push current into the panel |

What the readings mean:

* `V` is the **input bus voltage** (whichever source is higher, minus one
  diode drop) and `A`/`W` are the **total current and power from both sources
  together**. One shunt cannot tell how much came from the panel and how much
  from the generator; the dashboard labels the readings as *panel + generator*.
* Power used by the ESP32 and the servo is **not** included: those loads are
  fed from the battery side (see Power below), after the INA226.
* Alternative: placing the INA226 directly at the battery terminal would read
  battery voltage and the **net** battery current (charge minus load, negative
  when discharging). The firmware and backend handle negative current, but the
  readings would no longer show what the sources produce.
* Bus voltage limit: 36 V. Common-mode on IN+/IN−: 0–36 V. A spinning
  generator's voltage rises with speed: make sure it can never exceed 36 V
  (add a TVS/zener clamp if in doubt).
* Shunt full scale is ±81.92 mV. With the common **R100 (0.1 Ω)** shunt the
  maximum current is **0.82 A**. The limit applies to the **sum** of both
  sources: panel short-circuit current (Isc) + generator maximum current. If
  that sum is higher, replace the shunt (e.g. R010 = 0.01 Ω → 8.2 A) and
  update `INA226_SHUNT_OHM` and `INA226_MAX_CURRENT_A` in `include/config.h`.

## Power

```
 Battery ──► 5 V boost/buck ──► Servo V+ (with capacitor)
                         └────► ESP32 VIN (5 V)  — or power the ESP32 via USB
```

* An SG90 draws up to ~650 mA at stall: the ESP32's 3V3 regulator cannot
  supply this.
* A TP4056-type charger (1S Li-ion) needs about 4.5–6 V input. Both sources
  feed the same charger input, so the panel's Voc **and** the generator's
  voltage at its fastest expected speed (after the rectifier and diode drops)
  must stay within the charger's maximum input voltage. If the generator can
  exceed it, put a buck converter or a voltage clamp in front of the charger.
* Connect all grounds together: panel (−), generator bridge (−), charger,
  battery (−), 5 V supply, servo, INA226, ESP32.

## Assumptions to verify on your hardware

| Item | Assumed | Where to change |
|---|---|---|
| Panel | ~6 V | — |
| DC generator | ≤ 6 V at its fastest speed (after rectifier) | — |
| Panel Isc + generator max current | ≤ 0.8 A combined | shunt + `INA226_MAX_CURRENT_A` |
| INA226 shunt | R100 = 0.1 Ω | `INA226_SHUNT_OHM` |
| Max current | 0.8 A | `INA226_MAX_CURRENT_A` |
| INA226 address | 0x40 | `INA226_ADDRESS` |
| Servo | SG90/MG90S, 500–2400 µs | `SERVO_PULSE_MIN_US/MAX_US` |
| LDR modules | 4-pin with AO, output falls when brighter | `ldr_inverted` (dashboard) |
