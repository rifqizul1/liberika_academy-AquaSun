#include "telemetry.h"
#include <WiFi.h>
#include <HTTPClient.h>
#include <WebServer.h>
#include <ArduinoJson.h>
#include <time.h>
#include <esp_timer.h>
#include <esp_random.h>
#include "config.h"
#include "settings.h"
#include "wifi_link.h"

namespace {
struct Snapshot {
  bool          valid = false;
  TrackerReading tracker;
  PowerSample   power;
  EnergyStats   energy;
};

portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;
Snapshot shared;
WebServer statusServer(8080);  // port 80 is used by the Wi-Fi setup portal
bool ntpStarted = false;
uint32_t sentOk = 0, sentFail = 0;
int lastHttpCode = 0;
uint32_t bootId = 0;  // random per boot: lets the backend detect reboots (counter reset)

Snapshot takeSnapshot() {
  portENTER_CRITICAL(&mux);
  Snapshot s = shared;
  portEXIT_CRITICAL(&mux);
  return s;
}

bool timeSynced() { return time(nullptr) > 1700000000; }  // after Nov 2023

void buildTelemetry(const Snapshot& s, JsonDocument& doc) {
  doc["device_id"] = DEVICE_ID;
  doc["firmware_version"] = FIRMWARE_VERSION;
  doc["boot_id"] = bootId;
  doc["uptime_ms"] = esp_timer_get_time() / 1000;  // 64-bit, no 49-day wrap
  if (timeSynced()) {
    char buf[25];
    time_t now = time(nullptr);
    struct tm tm;
    gmtime_r(&now, &tm);
    strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%SZ", &tm);
    doc["device_time"] = buf;
  } else {
    doc["device_time"] = nullptr;
  }

  // Electrical values are null (not 0) when the sensor is not delivering data.
  const bool ok = s.power.ok;
  if (ok) {
    doc["voltage"] = s.power.bus_voltage_v;
    doc["current"] = s.power.current_a;
    doc["power"] = s.power.power_w;
    doc["shunt_voltage_mv"] = s.power.shunt_voltage_mv;
  } else {
    doc["voltage"] = nullptr;
    doc["current"] = nullptr;
    doc["power"] = nullptr;
    doc["shunt_voltage_mv"] = nullptr;
  }
  doc["energy_wh"] = s.energy.energy_wh;
  doc["ldr_1"] = s.tracker.ldr1;
  doc["ldr_2"] = s.tracker.ldr2;
  doc["ldr_diff"] = s.tracker.diff;
  doc["servo_angle"] = s.tracker.servo_angle;
  doc["tracking_direction"] = track_direction_name(s.tracker.direction);
  doc["tracking_status"] = s.tracker.enabled;
  doc["wifi_connected"] = wifi_connected();
  doc["rssi"] = WiFi.RSSI();
  doc["ina226_status"] = ok;
  doc["config_version"] = settings_version();
}

void handleConfigResponse(const String& body) {
  JsonDocument resp;
  if (deserializeJson(resp, body)) return;
  if (resp["config_version"].isNull() || !resp["config"].is<JsonObjectConst>()) return;
  const uint32_t version = resp["config_version"].as<uint32_t>();
  if (version == settings_version()) return;
  if (settings_apply_json(resp["config"].as<JsonObjectConst>(), version)) {
    Serial.printf("[CFG] applied config v%lu\n", (unsigned long)version);
  } else {
    Serial.printf("[CFG] rejected invalid config v%lu\n", (unsigned long)version);
  }
}

void sendTelemetry() {
  const Snapshot s = takeSnapshot();
  if (!s.valid) return;

  JsonDocument doc;
  buildTelemetry(s, doc);
  String payload;
  serializeJson(doc, payload);

  HTTPClient http;
  http.setConnectTimeout(HTTP_TIMEOUT_MS);
  http.setTimeout(HTTP_TIMEOUT_MS);
  if (!http.begin(settings_backend_url() + "/api/telemetry")) {
    sentFail++;
    return;
  }
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Key", DEVICE_KEY);
  lastHttpCode = http.POST(payload);
  if (lastHttpCode == 200) {
    sentOk++;
    handleConfigResponse(http.getString());
  } else {
    sentFail++;
    Serial.printf("[NET] POST failed: %d %s\n", lastHttpCode,
                  lastHttpCode < 0 ? HTTPClient::errorToString(lastHttpCode).c_str() : "");
  }
  http.end();
}

void handleStatus() {
  const Snapshot s = takeSnapshot();
  JsonDocument doc;
  buildTelemetry(s, doc);
  doc["energy_kwh"] = s.energy.energy_kwh();
  doc["peak_power"] = s.energy.peak_power_w;
  doc["avg_voltage"] = s.energy.avg_voltage_v;
  doc["avg_current"] = s.energy.avg_current_a;
  doc["ldr_1_raw"] = s.tracker.ldr1_raw;
  doc["ldr_2_raw"] = s.tracker.ldr2_raw;
  doc["backend_url"] = settings_backend_url();
  doc["telemetry_sent_ok"] = sentOk;
  doc["telemetry_sent_fail"] = sentFail;
  doc["last_http_code"] = lastHttpCode;
  settings_to_json(settings_get(), doc["settings"].to<JsonObject>());
  String out;
  serializeJson(doc, out);
  statusServer.sendHeader("Access-Control-Allow-Origin", "*");
  statusServer.send(200, "application/json", out);
}

void networkTask(void*) {
  wifi_begin();
  statusServer.on("/status", HTTP_GET, handleStatus);
  statusServer.begin();
  uint32_t lastSendMs = 0;

  for (;;) {
    wifi_process();
    const bool connected = wifi_connected();
    digitalWrite(PIN_LED, connected ? HIGH : LOW);

    if (connected) {
      if (!ntpStarted) {
        configTime(0, 0, NTP_SERVER);
        ntpStarted = true;
      }
      statusServer.handleClient();
      if (millis() - lastSendMs >= settings_get().telemetry_interval_ms) {
        lastSendMs = millis();
        sendTelemetry();
      }
    }
    vTaskDelay(pdMS_TO_TICKS(10));  // yields core 0; does not affect the control loop
  }
}
}  // namespace

void telemetry_begin() {
  pinMode(PIN_LED, OUTPUT);
  bootId = esp_random();
  // Core 0 (with the Wi-Fi stack); the Arduino loop runs on core 1.
  xTaskCreatePinnedToCore(networkTask, "net", 8192, nullptr, 1, nullptr, 0);
}

void telemetry_publish(const TrackerReading& t, const PowerSample& p, const EnergyStats& e) {
  portENTER_CRITICAL(&mux);
  shared.valid = true;
  shared.tracker = t;
  shared.power = p;
  shared.energy = e;
  portEXIT_CRITICAL(&mux);
}
