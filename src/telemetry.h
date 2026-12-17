// Telemetry: network task on core 0 (Wi-Fi, HTTP POST to backend, local
// /status endpoint, remote config). The control loop on core 1 only calls
// telemetry_publish(), which copies a snapshot under a spinlock and never blocks
// on the network.
#pragma once
#include "solar_tracker.h"
#include "energy_monitor.h"

void telemetry_begin();
void telemetry_publish(const TrackerReading& t, const PowerSample& p, const EnergyStats& e);
