// INA226 measurement of the combined charging input (solar panel + DC
// generator) and energy integration.
#pragma once
#include <Arduino.h>

// Raw measurements from the sensor (valid only when ok == true).
struct PowerSample {
  bool  ok = false;
  float bus_voltage_v = 0;
  float shunt_voltage_mv = 0;
  float current_a = 0;
  float power_w = 0;    // bus_voltage_v * current_a (signed)
};

// Derived metrics since boot.
struct EnergyStats {
  double energy_wh = 0;     // monotonic since boot (trapezoidal integration)
  float  peak_power_w = 0;
  float  avg_voltage_v = 0;
  float  avg_current_a = 0;
  uint32_t samples = 0;
  double energy_kwh() const { return energy_wh / 1000.0; }
};

class EnergyMonitor {
 public:
  bool begin();
  void update();   // call every INA226_READ_INTERVAL_MS
  bool sensorOk() const { return last_.ok; }
  const PowerSample& sample() const { return last_; }
  const EnergyStats& stats() const { return stats_; }

 private:
  bool configureSensor();
  PowerSample read();

  bool     initialized_ = false;
  uint32_t lastRetryMs_ = 0;
  PowerSample last_;
  EnergyStats stats_;
  bool     havePrev_ = false;   // previous valid sample for trapezoid
  float    prevPowerW_ = 0;
  int64_t  prevTimeUs_ = 0;
  double   sumV_ = 0, sumI_ = 0;
};
