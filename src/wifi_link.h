// Wi-Fi connection management (WiFiManager captive portal + auto-reconnect).
// Named wifi_link (not wifi_manager) to avoid clashing with <WiFiManager.h>
// on case-insensitive filesystems. Only called from the network task.
#pragma once
#include <Arduino.h>

void wifi_begin();      // non-blocking; opens setup portal if no saved network works
void wifi_process();    // call frequently from the network task
bool wifi_connected();
bool wifi_portal_active();
