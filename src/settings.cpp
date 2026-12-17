#include "settings.h"
#include <Preferences.h>
#include "config.h"

namespace {
Preferences prefs;
portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;
Settings current;
uint32_t currentVersion = 0;
String backendUrl;

constexpr const char* NS = "aquasun";

bool inRange(long v, long lo, long hi) { return v >= lo && v <= hi; }

bool validate(const Settings& s) {
  return inRange(s.telemetry_interval_ms, 1000, 300000) &&
         inRange(s.servo_min_angle, 0, 180) &&
         inRange(s.servo_max_angle, 0, 180) &&
         s.servo_min_angle < s.servo_max_angle &&
         inRange(s.servo_initial_angle, s.servo_min_angle, s.servo_max_angle) &&
         inRange(s.servo_step, 1, 10) &&
         inRange(s.servo_update_interval_ms, 10, 1000) &&
         inRange(s.ldr_tolerance, 0, 2000) &&
         inRange(s.ldr_samples, 1, 64);
}

void persist(const Settings& s, uint32_t version) {
  prefs.putBytes("settings", &s, sizeof(s));
  prefs.putUInt("version", version);
}
}  // namespace

void settings_begin() {
  prefs.begin(NS, false);
  Settings stored;
  if (prefs.getBytesLength("settings") == sizeof(Settings)) {
    prefs.getBytes("settings", &stored, sizeof(stored));
    if (validate(stored)) {
      current = stored;
      currentVersion = prefs.getUInt("version", 0);
    }
  }
  backendUrl = prefs.getString("backend_url", DEFAULT_BACKEND_URL);
}

Settings settings_get() {
  portENTER_CRITICAL(&mux);
  Settings copy = current;
  portEXIT_CRITICAL(&mux);
  return copy;
}

uint32_t settings_version() {
  portENTER_CRITICAL(&mux);
  uint32_t v = currentVersion;
  portEXIT_CRITICAL(&mux);
  return v;
}

bool settings_apply_json(JsonObjectConst cfg, uint32_t version) {
  // Every field is required: a partial object is treated as invalid rather
  // than silently mixed with old values.
  const char* keys[] = {"telemetry_interval_ms", "servo_min_angle", "servo_max_angle",
                        "servo_initial_angle", "servo_step", "servo_update_interval_ms",
                        "ldr_tolerance", "ldr_samples", "ldr_inverted", "servo_reversed",
                        "tracking_enabled"};
  for (const char* k : keys) {
    if (cfg[k].isNull()) return false;
  }
  Settings s;
  s.telemetry_interval_ms    = cfg["telemetry_interval_ms"].as<uint32_t>();
  s.servo_min_angle          = cfg["servo_min_angle"].as<int>();
  s.servo_max_angle          = cfg["servo_max_angle"].as<int>();
  s.servo_initial_angle      = cfg["servo_initial_angle"].as<int>();
  s.servo_step               = cfg["servo_step"].as<int>();
  s.servo_update_interval_ms = cfg["servo_update_interval_ms"].as<uint32_t>();
  s.ldr_tolerance            = cfg["ldr_tolerance"].as<int>();
  s.ldr_samples              = cfg["ldr_samples"].as<int>();
  s.ldr_inverted             = cfg["ldr_inverted"].as<bool>();
  s.servo_reversed           = cfg["servo_reversed"].as<bool>();
  s.tracking_enabled         = cfg["tracking_enabled"].as<bool>();
  if (!validate(s)) return false;

  portENTER_CRITICAL(&mux);
  current = s;
  currentVersion = version;
  portEXIT_CRITICAL(&mux);
  persist(s, version);  // NVS write outside the critical section
  return true;
}

void settings_to_json(const Settings& s, JsonObject out) {
  out["telemetry_interval_ms"]    = s.telemetry_interval_ms;
  out["servo_min_angle"]          = s.servo_min_angle;
  out["servo_max_angle"]          = s.servo_max_angle;
  out["servo_initial_angle"]      = s.servo_initial_angle;
  out["servo_step"]               = s.servo_step;
  out["servo_update_interval_ms"] = s.servo_update_interval_ms;
  out["ldr_tolerance"]            = s.ldr_tolerance;
  out["ldr_samples"]              = s.ldr_samples;
  out["ldr_inverted"]             = s.ldr_inverted;
  out["servo_reversed"]           = s.servo_reversed;
  out["tracking_enabled"]         = s.tracking_enabled;
}

// Only touched by the network task.
String settings_backend_url() { return backendUrl; }

void settings_set_backend_url(const String& url) {
  backendUrl = url;
  while (backendUrl.endsWith("/")) backendUrl.remove(backendUrl.length() - 1);
  prefs.putString("backend_url", backendUrl);
}
