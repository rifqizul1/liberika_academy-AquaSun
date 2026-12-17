// AquaSun - compile-time configuration.
// Everything here requires re-flashing to change. Settings that can be changed
// remotely from the dashboard live in settings.h (defaults below are used until
// the backend pushes a config).
#pragma once
#include <Arduino.h>

// ===================== DEVICE =====================
#define DEVICE_ID            "aquasun_001"
#define FIRMWARE_VERSION     "1.0.0"
// Shared secret sent as X-Device-Key. Must match AQUASUN_DEVICE_KEY on the backend.
#define DEVICE_KEY           "change-me-device-key"
// Default backend base URL. Can be overridden in the Wi-Fi setup portal
// (stored in NVS), so changing the backend host does not require re-flashing.
#define DEFAULT_BACKEND_URL  "http://192.168.1.100:8000"

// ===================== PINS (see docs/wiring_diagram.md) =====================
// LDRs must be on ADC1 (GPIO32-39): ADC2 cannot be used while Wi-Fi is active.
constexpr uint8_t PIN_LDR1  = 34;   // ADC1_CH6, input-only
constexpr uint8_t PIN_LDR2  = 35;   // ADC1_CH7, input-only
constexpr uint8_t PIN_SERVO = 18;   // LEDC PWM, not a strapping pin
constexpr uint8_t PIN_SDA   = 21;
constexpr uint8_t PIN_SCL   = 22;
constexpr uint8_t PIN_LED   = 2;    // on-board LED (strapping pin, LED only)

// ===================== SERVO =====================
constexpr int SERVO_PULSE_MIN_US = 500;   // SG90/MG90S typical; adjust to your servo
constexpr int SERVO_PULSE_MAX_US = 2400;

// ===================== INA226 =====================
// One INA226 on the shared charging input: solar panel + DC generator, joined
// by Schottky diodes before the charger (docs/wiring_diagram.md). It reads the
// combined input; the two sources cannot be told apart.
// VERIFY ON YOUR MODULE: the shunt is the large resistor marked e.g. "R100"
// (0.100 ohm) or "R010" (0.010 ohm). Full-scale shunt voltage is 81.92 mV, so
// max measurable current = 0.08192 / INA226_SHUNT_OHM (0.819 A for R100).
// INA226_MAX_CURRENT_A must be >= panel short-circuit current + generator max
// current (both flow through the shunt) and <= that limit.
constexpr uint8_t INA226_ADDRESS        = 0x40;   // A0=A1=GND
constexpr float   INA226_SHUNT_OHM      = 0.100f;
constexpr float   INA226_MAX_CURRENT_A  = 0.80f;
constexpr uint32_t INA226_READ_INTERVAL_MS  = 200;
constexpr uint32_t INA226_RETRY_INTERVAL_MS = 5000;
// |I| below this is reported as 0 (offset/noise floor, ~2 current LSB).
constexpr float   ZERO_CURRENT_A        = 0.002f;

// ===================== NETWORK =====================
#define WIFI_PORTAL_SSID     "AquaSun-Setup"
#define WIFI_PORTAL_PASSWORD "aquasun123"        // min 8 chars, or nullptr for open
constexpr uint32_t WIFI_PORTAL_TIMEOUT_S     = 180;   // portal closes, STA retries
constexpr uint32_t WIFI_OFFLINE_PORTAL_MS    = 180000; // offline this long -> reopen portal
constexpr uint32_t HTTP_TIMEOUT_MS           = 3000;
#define NTP_SERVER           "pool.ntp.org"

// ===================== DEBUG =====================
constexpr uint32_t SERIAL_BAUD           = 115200;
constexpr uint32_t DEBUG_INTERVAL_MS     = 1000;
