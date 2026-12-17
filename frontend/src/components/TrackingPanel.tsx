import type { Telemetry } from "../api";
import { directionLabel } from "../format";
import { Panel } from "./ui";

const ADC_MAX = 4095;

function LdrBar({ label, value, brighter }: { label: string; value: number | null; brighter: boolean }) {
  const pct = value === null ? 0 : (value / ADC_MAX) * 100;
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className={brighter ? "font-semibold text-sun-strong" : "font-medium text-muted"}>
          {label}{brighter && " · brighter"}
        </span>
        <span className="num font-medium">{value ?? "—"}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-panel-2" role="meter" aria-label={`${label} light intensity`}
        aria-valuemin={0} aria-valuemax={ADC_MAX} aria-valuenow={value ?? 0}>
        <div className="h-full rounded-full bg-linear-to-r from-sun-light to-sun transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Side view: semicircle of servo travel with the panel drawn at the current angle. */
function PanelOrientation({ angle }: { angle: number | null }) {
  const cx = 110, cy = 105, r = 80;
  // Servo 0° on the left, 90° straight up, 180° on the right.
  const rad = ((180 - (angle ?? 90)) * Math.PI) / 180;
  const nx = Math.cos(rad), ny = -Math.sin(rad);    // panel normal (where it faces)
  const px = -ny, py = nx;                          // panel surface direction
  const half = 42;
  return (
    <svg viewBox="0 0 220 125" className="w-full max-w-xs" role="img"
      aria-label={angle === null ? "Panel orientation unknown" : `Panel at servo angle ${angle} degrees`}>
      <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`} fill="none" stroke="var(--line)" strokeWidth={1.5} strokeDasharray="3 4" />
      {[0, 45, 90, 135, 180].map((a) => {
        const t = ((180 - a) * Math.PI) / 180;
        return (
          <text key={a} x={cx + (r + 12) * Math.cos(t)} y={cy - (r + 12) * Math.sin(t) + 3}
            textAnchor="middle" fontSize={9} fill="var(--muted)">{a}°</text>
        );
      })}
      <line x1={cx - 90} y1={cy + 14} x2={cx + 90} y2={cy + 14} stroke="var(--line)" />
      {angle !== null && (
        <>
          <line x1={cx} y1={cy} x2={cx + nx * (r - 6)} y2={cy + ny * (r - 6)} stroke="var(--sun)" strokeWidth={1.5} strokeDasharray="2 3" />
          <line x1={cx - px * half} y1={cy - py * half} x2={cx + px * half} y2={cy + py * half}
            stroke="var(--c-current)" strokeWidth={7} strokeLinecap="round" />
        </>
      )}
      <line x1={cx} y1={cy} x2={cx} y2={cy + 14} stroke="var(--muted)" strokeWidth={3} />
      <circle cx={cx} cy={cy} r={4} fill="var(--text)" />
    </svg>
  );
}

export function TrackingPanel({ t, stale }: { t: Telemetry | null; stale: boolean }) {
  return (
    <Panel title="Solar tracking" description="Panel orientation and LDR light balance" className={`h-full ${stale ? "opacity-60" : ""}`}>
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
        <div className="flex w-full flex-col items-center sm:w-1/2">
          <PanelOrientation angle={t?.servo_angle ?? null} />
          <div className="num -mt-1 text-3xl font-semibold tracking-tight">{t ? `${t.servo_angle}°` : "—"}</div>
          <div className="text-xs text-muted">servo angle</div>
        </div>
        <div className="w-full space-y-3 sm:w-1/2">
          <LdrBar label="LDR 1" value={t?.ldr_1 ?? null} brighter={!!t && t.ldr_diff > 0} />
          <LdrBar label="LDR 2" value={t?.ldr_2 ?? null} brighter={!!t && t.ldr_diff < 0} />
          <dl className="grid grid-cols-2 gap-2 pt-1 text-sm">
            <div className="rounded-xl bg-panel-2/60 px-3 py-2.5">
              <dt className="text-xs text-muted">Difference (1 − 2)</dt>
              <dd className="num font-semibold">{t ? (t.ldr_diff > 0 ? "+" : "") + t.ldr_diff : "—"}</dd>
            </div>
            <div className="rounded-xl bg-panel-2/60 px-3 py-2.5">
              <dt className="text-xs text-muted">Direction</dt>
              <dd className="font-semibold">{t ? directionLabel[t.tracking_direction] : "—"}</dd>
            </div>
          </dl>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted">
        Light intensity in ADC counts (0–4095, polarity-corrected). Angle scale shows servo travel; the real sky direction depends on how the panel is mounted.
      </p>
    </Panel>
  );
}
