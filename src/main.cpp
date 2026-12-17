// AquaSun - single-axis solar tracker + INA226 energy monitor (ESP32).
// The INA226 measures the combined input of the solar panel and a DC generator.
//
// Core 1 (this loop): solar tracking and INA226 sampling, strictly
// non-blocking (millis()-scheduled, no delay()).
// Core 0 (telemetry task): Wi-Fi, HTTP telemetry, remote config.

#include <Arduino.h>
#include "config.h"
#include "settings.h"
#include "solar_tracker.h"
#include "energy_monitor.h"
#include "telemetry.h"

SolarTracker tracker;
EnergyMonitor energy;

uint32_t lastTrackMs = 0;
uint32_t lastEnergyMs = 0;
uint32_t lastDebugMs = 0;

void printDebug() {
  const TrackerReading& t = tracker.reading();
  const PowerSample& p = energy.sample();
  // "label:value" pairs: readable in Serial Monitor and Serial Plotter.
  Serial.printf("ldr1:%d,ldr2:%d,diff:%d,angle:%d,dir:%s", t.ldr1, t.ldr2, t.diff,
                t.servo_angle, track_direction_name(t.direction));
  if (p.ok) {
    Serial.printf(",V:%.3f,mA:%.1f,W:%.3f,Wh:%.4f\n", p.bus_voltage_v, p.current_a * 1000,
                  p.power_w, energy.stats().energy_wh);
  } else {
    Serial.println(",ina226:offline");
  }
}

void setup() {
  Serial.begin(SERIAL_BAUD);
  Serial.printf("\nAquaSun %s (%s)\n", FIRMWARE_VERSION, DEVICE_ID);
  settings_begin();
  tracker.begin(settings_get());
  energy.begin();
  telemetry_begin();
}

void loop() {
  const uint32_t now = millis();
  const Settings s = settings_get();
  bool changed = false;

  if (now - lastTrackMs >= s.servo_update_interval_ms) {
    lastTrackMs = now;
    tracker.update(s);
    changed = true;
  }
  if (now - lastEnergyMs >= INA226_READ_INTERVAL_MS) {
    lastEnergyMs = now;
    energy.update();
    changed = true;
  }
  if (changed) telemetry_publish(tracker.reading(), energy.sample(), energy.stats());

  if (now - lastDebugMs >= DEBUG_INTERVAL_MS) {
    lastDebugMs = now;
    printDebug();
  }
}
