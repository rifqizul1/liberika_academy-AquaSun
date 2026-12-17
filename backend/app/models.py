"""Request/response models. TelemetryIn is the trust boundary for device data."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

TrackingDirection = Literal["hold", "toward_ldr1", "toward_ldr2", "limit", "disabled"]


class TelemetryIn(BaseModel):
    model_config = ConfigDict(extra="ignore", allow_inf_nan=False)

    device_id: str = Field(pattern=r"^[A-Za-z0-9_-]{1,32}$")
    firmware_version: str | None = Field(default=None, max_length=16)
    boot_id: int = Field(ge=0, le=0xFFFFFFFF)
    uptime_ms: int = Field(ge=0)
    device_time: datetime | None = None

    # INA226 bus input is rated to 36 V; shunt full scale is +/-81.92 mV.
    voltage: float | None = Field(default=None, ge=-0.5, le=40)
    current: float | None = Field(default=None, ge=-20, le=20)
    power: float | None = Field(default=None, ge=-800, le=800)
    shunt_voltage_mv: float | None = Field(default=None, ge=-82, le=82)
    energy_wh: float = Field(ge=-1e6, le=1e7)

    ldr_1: int = Field(ge=0, le=4095)
    ldr_2: int = Field(ge=0, le=4095)
    ldr_diff: int = Field(ge=-4095, le=4095)
    servo_angle: int = Field(ge=0, le=180)
    tracking_direction: TrackingDirection
    tracking_status: bool
    wifi_connected: bool
    rssi: int | None = Field(default=None, ge=-127, le=0)
    ina226_status: bool
    config_version: int = Field(ge=0)

    @model_validator(mode="after")
    def electrical_values_require_sensor(self):
        # Never store numbers the sensor did not actually deliver.
        if not self.ina226_status:
            self.voltage = self.current = self.power = self.shunt_voltage_mv = None
        return self


class DeviceConfig(BaseModel):
    """Remote-changeable settings. Bounds mirror validate() in src/settings.cpp."""

    model_config = ConfigDict(extra="forbid")

    telemetry_interval_ms: int = Field(5000, ge=1000, le=300000)
    servo_min_angle: int = Field(0, ge=0, le=180)
    servo_max_angle: int = Field(180, ge=0, le=180)
    servo_initial_angle: int = Field(90, ge=0, le=180)
    servo_step: int = Field(1, ge=1, le=10)
    servo_update_interval_ms: int = Field(30, ge=10, le=1000)
    ldr_tolerance: int = Field(100, ge=0, le=2000)
    ldr_samples: int = Field(10, ge=1, le=64)
    ldr_inverted: bool = True
    servo_reversed: bool = False
    tracking_enabled: bool = True

    @model_validator(mode="after")
    def angles_consistent(self):
        if self.servo_min_angle >= self.servo_max_angle:
            raise ValueError("servo_min_angle must be less than servo_max_angle")
        if not self.servo_min_angle <= self.servo_initial_angle <= self.servo_max_angle:
            raise ValueError("servo_initial_angle must be between min and max angle")
        return self
