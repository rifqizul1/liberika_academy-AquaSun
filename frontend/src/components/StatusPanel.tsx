import { Clock, Cpu, Crosshair, Gauge, RotateCw, Wifi, type LucideIcon } from "lucide-react";
import type { LiveState } from "../useLive";
import { directionLabel, fmtAgo, fmtDateTime, fmtUptime } from "../format";
import { Dot, Panel, type Tone } from "./ui";

const TONE_TEXT: Record<Tone, string> = {
  ok: "text-accent",
  warn: "text-warn",
  bad: "text-bad",
  muted: "text-muted",
};

function Row({ label, icon: Icon, tone, value, detail }: { label: string; icon: LucideIcon; tone: Tone; value: string; detail?: string }) {
  return (
    <div className="flex items-start gap-3 rounded-xl bg-panel-2/60 px-3 py-2.5">
      <Icon className={`mt-0.5 size-4 shrink-0 ${TONE_TEXT[tone]}`} aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="text-xs text-muted">{label}</div>
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <Dot tone={tone} />
          <span className="truncate">{value}</span>
        </div>
        {detail && <div className="truncate text-xs text-muted">{detail}</div>}
      </div>
    </div>
  );
}

function rssiQuality(rssi: number): string {
  return rssi >= -60 ? "strong" : rssi >= -70 ? "good" : rssi >= -80 ? "weak" : "poor";
}

export function StatusPanel({ live }: { live: LiveState }) {
  const t = live.latest;
  const on = live.online;
  // When the device is offline these are its last reported states, not current ones.
  const lastKnown = on ? "" : " (last known)";

  return (
    <Panel title="System status" description={`Dashboard link: ${live.link === "live" ? "real-time" : live.link}`} className="h-full">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <Row
          label="ESP32"
          icon={Cpu}
          tone={!t ? "muted" : on ? "ok" : "bad"}
          value={!t ? "No data yet" : on ? "Online" : "Offline"}
          detail={t ? `Uptime ${fmtUptime(t.uptime_ms)}${t.firmware_version ? ` · fw ${t.firmware_version}` : ""}` : undefined}
        />
        <Row
          label="Wi-Fi"
          icon={Wifi}
          tone={!t || !on ? "muted" : t.rssi !== null && t.rssi < -80 ? "warn" : "ok"}
          value={!t ? "—" : on ? (t.rssi !== null ? `${t.rssi} dBm` : "Connected") : "Unknown"}
          detail={t?.rssi != null && on ? `Signal ${rssiQuality(t.rssi)}` : undefined}
        />
        <Row
          label="INA226 sensor"
          icon={Gauge}
          tone={!t ? "muted" : t.ina226_status ? (on ? "ok" : "muted") : "bad"}
          value={!t ? "—" : (t.ina226_status ? "OK" : "Not responding") + lastKnown}
        />
        <Row
          label="Solar tracking"
          icon={Crosshair}
          tone={!t ? "muted" : !t.tracking_status ? "warn" : on ? "ok" : "muted"}
          value={!t ? "—" : (t.tracking_status ? "Enabled" : "Disabled") + lastKnown}
          detail={t ? directionLabel[t.tracking_direction] : undefined}
        />
        <Row label="Servo position" icon={RotateCw} tone={t && on ? "ok" : "muted"} value={t ? `${t.servo_angle}°` : "—"} />
        <Row
          label="Last update"
          icon={Clock}
          tone={!t ? "muted" : on ? "ok" : "bad"}
          value={t ? fmtAgo(Date.now() - t.ts) : "—"}
          detail={t ? fmtDateTime(t.ts) : undefined}
        />
      </div>
    </Panel>
  );
}
