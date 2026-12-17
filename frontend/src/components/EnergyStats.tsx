import type { StatsResponse } from "../api";
import { fmt, fmtEnergy } from "../format";
import { Panel } from "./ui";

function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="rounded-xl bg-panel-2/60 px-3.5 py-3">
      <div className="text-xs font-medium text-muted">{label}</div>
      <div className="mt-0.5">
        <span className="num text-xl font-semibold tracking-tight">{value}</span>{" "}
        <span className="text-xs text-muted">{unit}</span>
      </div>
    </div>
  );
}

export function EnergyStats({ stats, error }: { stats: StatsResponse | null; error: string | null }) {
  const e = (wh: number | undefined) => fmtEnergy(wh);
  const today = stats?.today;
  return (
    <Panel title="Energy statistics" description={`Computed from stored measurements${stats ? ` · server time zone ${stats.timezone}` : ""}`}>
      {error && <p className="mb-2 text-sm text-bad">Could not load statistics: {error}</p>}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {([
          ["Today", stats?.energy_today_wh],
          ["This week", stats?.energy_week_wh],
          ["This month", stats?.energy_month_wh],
          ["All time", stats?.energy_total_wh],
        ] as const).map(([label, wh]) => (
          <Stat key={label} label={label} value={e(wh).value} unit={e(wh).unit} />
        ))}
      </div>
      <h3 className="mb-2 mt-5 text-sm font-semibold">Today <span className="font-normal text-muted">· {today?.samples ?? 0} valid samples</span></h3>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat label="Peak power" value={fmt(today?.peak_power, 2)} unit="W" />
        <Stat label="Average power" value={fmt(today?.avg_power, 2)} unit="W" />
        <Stat label="Average voltage" value={fmt(today?.avg_voltage, 2)} unit="V" />
        <Stat label="Average current" value={fmt(today?.avg_current, 3)} unit="A" />
      </div>
      <p className="mt-3 text-xs text-muted">Combined input from the solar panel and DC generator, measured before the charger. The two sources are not measured separately.</p>
    </Panel>
  );
}
