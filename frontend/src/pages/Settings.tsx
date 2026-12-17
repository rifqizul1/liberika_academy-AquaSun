import { useEffect, useState } from "react";
import { api, ApiError, type ConfigResponse, type DeviceConfig } from "../api";
import { Notice, Panel, btnOutline, btnPrimary } from "../components/ui";

type NumKey = { [K in keyof DeviceConfig]: DeviceConfig[K] extends number ? K : never }[keyof DeviceConfig];
type BoolKey = { [K in keyof DeviceConfig]: DeviceConfig[K] extends boolean ? K : never }[keyof DeviceConfig];

// Bounds mirror backend/app/models.py and src/settings.cpp.
const NUMBER_FIELDS: { key: NumKey; label: string; unit: string; min: number; max: number; help?: string }[] = [
  { key: "telemetry_interval_ms", label: "Telemetry interval", unit: "ms", min: 1000, max: 300000 },
  { key: "servo_min_angle", label: "Servo minimum angle", unit: "°", min: 0, max: 180 },
  { key: "servo_max_angle", label: "Servo maximum angle", unit: "°", min: 0, max: 180 },
  { key: "servo_initial_angle", label: "Servo initial angle", unit: "°", min: 0, max: 180, help: "Applied at next boot" },
  { key: "servo_step", label: "Servo step", unit: "°/update", min: 1, max: 10 },
  { key: "servo_update_interval_ms", label: "Servo update interval", unit: "ms", min: 10, max: 1000 },
  { key: "ldr_tolerance", label: "LDR tolerance (deadband)", unit: "counts", min: 0, max: 2000, help: "12-bit ADC counts" },
  { key: "ldr_samples", label: "LDR averaging samples", unit: "", min: 1, max: 64 },
];
const BOOL_FIELDS: { key: BoolKey; label: string; help: string }[] = [
  { key: "tracking_enabled", label: "Solar tracking enabled", help: "Off = servo holds its position" },
  { key: "ldr_inverted", label: "LDR polarity inverted", help: "On if the module output falls as light increases" },
  { key: "servo_reversed", label: "Servo direction reversed", help: "On if the panel turns away from the brighter LDR" },
];

const FIRMWARE_ONLY: [string, string][] = [
  ["Wi-Fi SSID / password", "Setup portal: join the “AquaSun-Setup” access point (opens when the saved network is unreachable)"],
  ["Backend URL", "Setup portal, or DEFAULT_BACKEND_URL in include/config.h"],
  ["Device ID & device key", "DEVICE_ID, DEVICE_KEY in include/config.h"],
  ["Pin assignments", "PIN_* in include/config.h"],
  ["INA226 shunt resistance & max current", "INA226_SHUNT_OHM, INA226_MAX_CURRENT_A in include/config.h"],
  ["INA226 address, averaging, read interval", "include/config.h, src/energy_monitor.cpp"],
  ["Servo pulse range", "SERVO_PULSE_MIN_US / MAX_US in include/config.h"],
];

function validate(c: DeviceConfig): string | null {
  for (const f of NUMBER_FIELDS) {
    const v = c[f.key];
    if (!Number.isInteger(v) || v < f.min || v > f.max) return `${f.label} must be a whole number between ${f.min} and ${f.max}.`;
  }
  if (c.servo_min_angle >= c.servo_max_angle) return "Servo minimum angle must be less than maximum angle.";
  if (c.servo_initial_angle < c.servo_min_angle || c.servo_initial_angle > c.servo_max_angle)
    return "Servo initial angle must be between minimum and maximum.";
  return null;
}

export function Settings() {
  const [resp, setResp] = useState<ConfigResponse | null>(null);
  const [cfg, setCfg] = useState<DeviceConfig | null>(null);
  const [token, setToken] = useState(() => sessionStorage.getItem("aquasun_admin") ?? "");
  const [status, setStatus] = useState<{ tone: "ok" | "bad"; msg: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const load = () =>
    api.config().then((r) => { setResp(r); setCfg(r.config); })
      .catch((e: Error) => setStatus({ tone: "bad", msg: `Could not load settings: ${e.message}` }));
  useEffect(() => { load(); }, []);

  if (!cfg || !resp) return <Panel title="Device settings"><p className="text-sm text-muted">{status?.msg ?? "Loading…"}</p></Panel>;

  const error = validate(cfg);
  const dirty = JSON.stringify(cfg) !== JSON.stringify(resp.config);
  const synced = resp.device_config_version !== null && resp.device_config_version === resp.config_version;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (error) return;
    setSaving(true);
    try {
      sessionStorage.setItem("aquasun_admin", token);
      await api.saveConfig(cfg, token);
      setStatus({ tone: "ok", msg: "Saved. The device applies it with its next telemetry upload." });
      await load();
    } catch (err) {
      const msg = err instanceof ApiError && err.status === 401 ? "Admin token is wrong." : (err as Error).message;
      setStatus({ tone: "bad", msg: `Not saved: ${msg}` });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-5 lg:gap-6">
      <form onSubmit={save} className="lg:col-span-3">
        <Panel title="Remote settings" description="Applied over Wi-Fi with the next telemetry upload">
          <div className="mb-4 text-xs text-muted">
            {resp.is_default
              ? "Never configured from the dashboard: the device is using its firmware defaults (shown below)."
              : synced
                ? <Notice tone="ok">Device is running this configuration.</Notice>
                : <Notice tone="warn">Waiting for the device to pick up the latest configuration.</Notice>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {NUMBER_FIELDS.map((f) => (
              <label key={f.key} className="flex flex-col gap-1.5 text-xs font-medium text-muted">
                <span className="text-text">{f.label}{f.unit && <span className="ml-1">({f.unit})</span>}</span>
                <input type="number" inputMode="numeric" min={f.min} max={f.max} step={1} value={cfg[f.key]}
                  onChange={(e) => setCfg({ ...cfg, [f.key]: e.target.value === "" ? NaN : Number(e.target.value) })} />
                {f.help && <span className="text-[11px] font-normal">{f.help}</span>}
              </label>
            ))}
          </div>
          <div className="mt-4 space-y-2">
            {BOOL_FIELDS.map((f) => (
              <label key={f.key} className="flex cursor-pointer items-start gap-3 rounded-xl bg-panel-2/60 px-3.5 py-3 ring-1 ring-transparent transition-colors hover:ring-line">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--accent)]" checked={cfg[f.key]}
                  onChange={(e) => setCfg({ ...cfg, [f.key]: e.target.checked })} />
                <span>
                  <span className="block text-sm font-medium">{f.label}</span>
                  <span className="block text-xs text-muted">{f.help}</span>
                </span>
              </label>
            ))}
          </div>
          {resp.admin_token_required && (
            <label className="mt-4 flex flex-col gap-1.5 text-xs font-medium text-muted">
              Admin token
              <input type="password" autoComplete="current-password" value={token} onChange={(e) => setToken(e.target.value)} />
            </label>
          )}
          <div className="mt-5 space-y-3">
            {error && <Notice tone="bad">{error}</Notice>}
            {status && <Notice tone={status.tone}>{status.msg}</Notice>}
            <div className="flex gap-2">
              <button type="submit" disabled={!!error || saving || (!dirty && !resp.is_default)}
                className={btnPrimary}>
                {saving ? "Saving…" : "Save to device"}
              </button>
              <button type="button" disabled={!dirty} onClick={() => setCfg(resp.config)}
                className={btnOutline}>Revert</button>
            </div>
          </div>
        </Panel>
      </form>

      <div className="lg:col-span-2">
        <Panel title="Firmware settings" description="Require re-flashing or the Wi-Fi setup portal">
          <dl className="space-y-2 text-sm">
            {FIRMWARE_ONLY.map(([name, where]) => (
              <div key={name} className="rounded-xl bg-panel-2/60 px-3.5 py-2.5">
                <dt className="font-medium">{name}</dt>
                <dd className="mt-0.5 text-xs text-muted">{where}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-xs text-muted">
            Wi-Fi is deliberately not changeable from here: a wrong remote setting could disconnect the device with no way back. The setup portal always works locally.
          </p>
        </Panel>
      </div>
    </div>
  );
}
