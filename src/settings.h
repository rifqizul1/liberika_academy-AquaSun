// Remote-configurable runtime settings, persisted in NVS.
// Written by the network task (core 0), read by the control loop (core 1);
// all access goes through the locked accessors below.
#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>

struct Settings {
  uint32_t telemetry_interval_ms   = 5000;
  int      servo_min_angle         = 0;
  int      servo_max_angle         = 180;
  int      servo_initial_angle     = 90;
  int      servo_step              = 1;
  uint32_t servo_update_interval_ms = 30;
  int      ldr_tolerance           = 100;   // 12-bit ADC counts (0-4095)
  int      ldr_samples             = 10;
  bool     ldr_inverted            = true;  // module AO falls as light rises
  bool     servo_reversed          = false;
  bool     tracking_enabled        = true;
};

void     settings_begin();
Settings settings_get();
uint32_t settings_version();

// Validates and applies a config object from the backend. Persists to NVS.
// Returns false (and changes nothing) if any field is missing or out of range.
bool     settings_apply_json(JsonObjectConst cfg, uint32_t version);
void     settings_to_json(const Settings& s, JsonObject out);

String   settings_backend_url();
void     settings_set_backend_url(const String& url);
