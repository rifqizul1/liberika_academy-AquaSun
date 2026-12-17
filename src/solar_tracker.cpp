#include "solar_tracker.h"
#include <ESP32Servo.h>
#include "config.h"

namespace {
Servo servo;
constexpr int ADC_MAX = 4095;

int readAverage(uint8_t pin, int samples) {
  long sum = 0;
  for (int i = 0; i < samples; ++i) sum += analogRead(pin);
  return (int)(sum / samples);
}
}  // namespace

const char* track_direction_name(TrackDirection d) {
  switch (d) {
    case TrackDirection::TowardLdr1: return "toward_ldr1";
    case TrackDirection::TowardLdr2: return "toward_ldr2";
    case TrackDirection::Limit:      return "limit";
    case TrackDirection::Disabled:   return "disabled";
    default:                         return "hold";
  }
}

void SolarTracker::begin(const Settings& s) {
  analogReadResolution(12);
  analogSetPinAttenuation(PIN_LDR1, ADC_11db);  // full 0-3.3 V range
  analogSetPinAttenuation(PIN_LDR2, ADC_11db);
  servo.setPeriodHertz(50);
  servo.attach(PIN_SERVO, SERVO_PULSE_MIN_US, SERVO_PULSE_MAX_US);
  r_.servo_angle = constrain(s.servo_initial_angle, s.servo_min_angle, s.servo_max_angle);
  servo.write(r_.servo_angle);
}

void SolarTracker::update(const Settings& s) {
  r_.ldr1_raw = readAverage(PIN_LDR1, s.ldr_samples);
  r_.ldr2_raw = readAverage(PIN_LDR2, s.ldr_samples);
  r_.ldr1 = s.ldr_inverted ? ADC_MAX - r_.ldr1_raw : r_.ldr1_raw;
  r_.ldr2 = s.ldr_inverted ? ADC_MAX - r_.ldr2_raw : r_.ldr2_raw;
  r_.diff = r_.ldr1 - r_.ldr2;
  r_.enabled = s.tracking_enabled;

  // Remote limits may have changed: keep the servo inside them.
  int angle = constrain(r_.servo_angle, s.servo_min_angle, s.servo_max_angle);

  if (!s.tracking_enabled) {
    r_.direction = TrackDirection::Disabled;
  } else if (abs(r_.diff) <= s.ldr_tolerance) {
    r_.direction = TrackDirection::Hold;
  } else {
    // LDR1 brighter -> increase angle (unless servo is mounted reversed).
    const bool towardLdr1 = r_.diff > 0;
    const int sign = (towardLdr1 != s.servo_reversed) ? 1 : -1;
    const int target = constrain(angle + sign * s.servo_step, s.servo_min_angle, s.servo_max_angle);
    r_.direction = (target == angle) ? TrackDirection::Limit
                   : towardLdr1      ? TrackDirection::TowardLdr1
                                     : TrackDirection::TowardLdr2;
    angle = target;
  }

  if (angle != r_.servo_angle) {
    r_.servo_angle = angle;
    servo.write(angle);
  }
}
