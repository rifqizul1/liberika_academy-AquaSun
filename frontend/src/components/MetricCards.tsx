import { Activity, BatteryCharging, Gauge, Minus, TrendingDown, TrendingUp, Zap, type LucideIcon } from "lucide-react";
import type { LiveState } from "../useLive";
import { fmt, fmtEnergy } from "../format";
import { IconTile, cardClass } from "./ui";

interface CardProps {
  label: string;
  icon: LucideIcon;
  value: string;
  unit: string;
  color: string; // CSS var name
  trend?: { delta: number; digits: number; unit: string } | null;
  note?: string;
  stale: boolean;
}

function Card({ label, icon, value, unit, color, trend, note, stale }: CardProps) {
  const up = trend && trend.delta > 0;
  const flat = !trend || Math.abs(trend.delta) < Math.pow(10, -trend.digits);
  const TrendIcon = flat ? Minus : up ? TrendingUp : TrendingDown;
  return (
    <div className={`${cardClass} flex flex-col gap-3 p-4 transition-opacity sm:p-5 ${stale ? "opacity-60" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile icon={icon} color={`var(${color})`} />
          <span className="truncate text-sm font-medium text-muted">{label}</span>
        </div>
        {stale && (
          <span className="rounded-full bg-sun-soft px-2 py-0.5 text-[11px] font-semibold text-sun-strong ring-1 ring-sun-light/60">Stale</span>
        )}
      </div>
      <div className="flex items-baseline gap-1">
        <span className="num text-3xl font-semibold tracking-tight sm:text-4xl">{value}</span>
        <span className="text-base font-medium text-muted">{unit}</span>
      </div>
      <div className="min-h-4 text-xs text-muted">
        {note ??
          (trend &&
            (flat ? (
              <span className="inline-flex items-center gap-1"><TrendIcon className="size-3.5" aria-hidden /> No change vs previous</span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <TrendIcon className={`size-3.5 ${up ? "text-accent" : "text-warn"}`} aria-hidden />
                <span className="num font-medium text-text">{up ? "+" : ""}{trend.delta.toFixed(trend.digits)} {trend.unit}</span> vs previous
              </span>
            )))}
      </div>
    </div>
  );
}

function diff(a: number | null | undefined, b: number | null | undefined) {
  return a == null || b == null ? null : a - b;
}

export function MetricCards({ live, energyTodayWh }: { live: LiveState; energyTodayWh: number | null }) {
  const t = live.latest;
  const p = live.previous;
  const stale = !!t && !live.online;
  const sensorDown = !!t && !t.ina226_status;
  const sensorNote = sensorDown ? "INA226 not responding" : undefined;
  const mk = (d: number | null, digits: number, unit: string) => (d === null ? null : { delta: d, digits, unit });
  const energy = fmtEnergy(energyTodayWh);

  return (
    <section aria-labelledby="input-heading" className="space-y-2">
      <p id="input-heading" className="text-xs text-muted">
        Combined input from the <span className="font-medium text-text">solar panel + DC generator</span>, measured by one INA226 before the charger.
      </p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Card label="Input voltage" icon={Gauge} value={fmt(t?.voltage, 2)} unit="V" color="--c-voltage" stale={stale}
          note={sensorNote} trend={mk(diff(t?.voltage, p?.voltage), 2, "V")} />
        <Card label="Input current" icon={Activity} value={fmt(t?.current, 3)} unit="A" color="--c-current" stale={stale}
          note={sensorNote} trend={mk(diff(t?.current, p?.current), 3, "A")} />
        <Card label="Input power" icon={Zap} value={fmt(t?.power, 2)} unit="W" color="--c-power" stale={stale}
          note={sensorNote} trend={mk(diff(t?.power, p?.power), 2, "W")} />
        <Card label="Energy today" icon={BatteryCharging} value={energy.value} unit={energy.unit} color="--c-energy" stale={stale}
          note={t ? `Device counter since boot: ${fmtEnergy(t.energy_wh).value} ${fmtEnergy(t.energy_wh).unit}` : undefined} />
      </div>
    </section>
  );
}
