// Single-axis solar tracker: two LDRs + one servo.
#pragma once
#include <Arduino.h>
#include "settings.h"

enum class TrackDirection : uint8_t { Hold, TowardLdr1, TowardLdr2, Limit, Disabled };
const char* track_direction_name(TrackDirection d);

struct TrackerReading {
  int ldr1_raw = 0, ldr2_raw = 0;   // averaged ADC counts (0-4095)
  int ldr1 = 0, ldr2 = 0;           // light intensity, larger = brighter
  int diff = 0;                     // ldr1 - ldr2
  int servo_angle = 0;
  TrackDirection direction = TrackDirection::Hold;
  bool enabled = false;
};

class SolarTracker {
 public:
  void begin(const Settings& s);
  void update(const Settings& s);   // call every servo_update_interval_ms
  const TrackerReading& reading() const { return r_; }

 private:
  TrackerReading r_;
};
