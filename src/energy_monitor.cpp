#include "energy_monitor.h"
#include <Wire.h>
#include <INA226.h>
#include <esp_timer.h>
#include "config.h"

namespace {
INA226 ina(INA226_ADDRESS, &Wire);
}

bool EnergyMonitor::begin() {
  Wire.begin(PIN_SDA, PIN_SCL);
  Wire.setClock(400000);
  Wire.setTimeOut(20);  // ms; a stuck bus must not stall the control loop
  initialized_ = configureSensor();
  lastRetryMs_ = millis();
  return initialized_;
}

bool EnergyMonitor::configureSensor() {
  if (!ina.begin()) {
    Serial.println("[INA226] not found on I2C");
    return false;
  }
  int err = ina.setMaxCurrentShunt(INA226_MAX_CURRENT_A, INA226_SHUNT_OHM);
  if (err != INA226_ERR_NONE) {
    Serial.printf("[INA226] calibration error 0x%04X\n", err);
    return false;
  }
  // 16 averages x 1.1 ms (bus + shunt) => new result every ~35 ms.
  ina.setAverage(INA226_16_SAMPLES);
  ina.setBusVoltageConversionTime(INA226_1100_us);
  ina.setShuntVoltageConversionTime(INA226_1100_us);
  ina.setModeShuntBusContinuous();
  Serial.printf("[INA226] ok: shunt=%.4f ohm, Imax=%.3f A, LSB=%.3f mA\n",
                INA226_SHUNT_OHM, INA226_MAX_CURRENT_A, ina.getCurrentLSB_mA());
  return ina.getLastError() == 0;
}

PowerSample EnergyMonitor::read() {
  PowerSample s;
  if (!ina.isConnected()) return s;
  ina.getLastError();  // clear
  s.bus_voltage_v    = ina.getBusVoltage();
  s.shunt_voltage_mv = ina.getShuntVoltage_mV();
  s.current_a        = ina.getCurrent();
  if (ina.getLastError() != 0) return s;  // I2C read failed mid-way

  if (fabsf(s.current_a) < ZERO_CURRENT_A) {
    s.current_a = 0;
    s.shunt_voltage_mv = 0;
  }
  s.power_w = s.bus_voltage_v * s.current_a;
  s.ok = true;
  return s;
}

void EnergyMonitor::update() {
  if (!initialized_) {
    if (millis() - lastRetryMs_ >= INA226_RETRY_INTERVAL_MS) {
      lastRetryMs_ = millis();
      initialized_ = configureSensor();
    }
    if (!initialized_) {
      last_ = PowerSample{};
      havePrev_ = false;
      return;
    }
  }

  const int64_t nowUs = esp_timer_get_time();
  last_ = read();
  if (!last_.ok) {
    // Do not integrate across a gap we did not measure; re-init the sensor
    // (it may have lost power and its calibration register).
    havePrev_ = false;
    initialized_ = false;
    lastRetryMs_ = millis();
    return;
  }

  if (havePrev_) {
    const double dtHours = (nowUs - prevTimeUs_) / 3.6e9;
    stats_.energy_wh += 0.5 * (prevPowerW_ + last_.power_w) * dtHours;
  }
  havePrev_ = true;
  prevPowerW_ = last_.power_w;
  prevTimeUs_ = nowUs;

  stats_.samples++;
  sumV_ += last_.bus_voltage_v;
  sumI_ += last_.current_a;
  stats_.avg_voltage_v = sumV_ / stats_.samples;
  stats_.avg_current_a = sumI_ / stats_.samples;
  if (last_.power_w > stats_.peak_power_w) stats_.peak_power_w = last_.power_w;
}
