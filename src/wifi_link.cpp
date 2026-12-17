#include "wifi_link.h"
#include <WiFi.h>
#include <WiFiManager.h>
#include "config.h"
#include "settings.h"

namespace {
WiFiManager wm;
WiFiManagerParameter* backendParam = nullptr;
uint32_t offlineSinceMs = 0;
bool wasConnected = false;

void onSaveParams() {
  String url = backendParam->getValue();
  url.trim();
  if (url.startsWith("http://") || url.startsWith("https://")) {
    settings_set_backend_url(url);
    Serial.printf("[WiFi] backend URL set to %s\n", url.c_str());
  }
}
}  // namespace

void wifi_begin() {
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.setSleep(false);

  static String urlDefault = settings_backend_url();
  backendParam = new WiFiManagerParameter("backend", "Backend URL (http://host:8000)",
                                          urlDefault.c_str(), 96);
  wm.addParameter(backendParam);
  wm.setSaveParamsCallback(onSaveParams);
  wm.setConfigPortalBlocking(false);
  wm.setConfigPortalTimeout(WIFI_PORTAL_TIMEOUT_S);
  wm.setConnectTimeout(20);

  if (wm.autoConnect(WIFI_PORTAL_SSID, WIFI_PORTAL_PASSWORD)) {
    Serial.printf("[WiFi] connected to %s, IP %s\n", WiFi.SSID().c_str(),
                  WiFi.localIP().toString().c_str());
  } else {
    Serial.printf("[WiFi] setup portal '%s' started (192.168.4.1)\n", WIFI_PORTAL_SSID);
  }
  offlineSinceMs = millis();
}

void wifi_process() {
  wm.process();  // drives the non-blocking portal

  const bool connected = WiFi.status() == WL_CONNECTED;
  if (connected != wasConnected) {
    wasConnected = connected;
    if (connected) {
      Serial.printf("[WiFi] connected, IP %s RSSI %d\n", WiFi.localIP().toString().c_str(),
                    WiFi.RSSI());
    } else {
      Serial.println("[WiFi] disconnected, auto-reconnecting");
      offlineSinceMs = millis();
    }
  }

  // Saved network gone for a long time (e.g. router replaced): reopen the
  // portal. It times out after WIFI_PORTAL_TIMEOUT_S and STA keeps retrying.
  if (!connected && !wm.getConfigPortalActive() &&
      millis() - offlineSinceMs >= WIFI_OFFLINE_PORTAL_MS) {
    Serial.println("[WiFi] offline too long, opening setup portal");
    wm.startConfigPortal(WIFI_PORTAL_SSID, WIFI_PORTAL_PASSWORD);
    offlineSinceMs = millis();
  }
}

bool wifi_connected() { return WiFi.status() == WL_CONNECTED; }
bool wifi_portal_active() { return wm.getConfigPortalActive(); }
