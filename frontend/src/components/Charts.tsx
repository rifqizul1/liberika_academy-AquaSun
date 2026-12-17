import { useEffect, useMemo, useRef, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, type Range, type SeriesPoint, type SeriesResponse } from "../api";
import { Panel, Segmented } from "./ui";

const RANGES = ["1h", "6h", "24h", "7d"] as const;

type Key = "voltage" | "current" | "power" | "energy_wh";
const CHARTS: { key: Key; title: string; unit: string; color: string; digits: number }[] = [
  { key: "voltage", title: "Voltage", unit: "V", color: "var(--c-voltage)", digits: 2 },
  { key: "current", title: "Current", unit: "A", color: "var(--c-current)", digits: 3 },
  { key: "power", title: "Power", unit: "W", color: "var(--c-power)", digits: 2 },
  { key: "energy_wh", title: "Accumulated energy (in range)", unit: "Wh", color: "var(--c-energy)", digits: 3 },
];

type Point = Omit<SeriesPoint, "energy_wh"> & { energy_wh: number | null };

/** Insert null points where buckets are missing, so gaps show as gaps, not as straight lines. */
function withGaps(s: SeriesResponse): Point[] {
  const out: Point[] = [];
  for (const p of s.points) {
    const prev = out[out.length - 1];
    if (prev && p.t - prev.t > s.bucket_ms * 1.5) {
      out.push({ t: prev.t + s.bucket_ms, voltage: null, current: null, power: null, energy_wh: null });
    }
    out.push(p);
  }
  return out;
}

function tickFormat(range: Range) {
  return (t: number) => {
    const d = new Date(t);
    return range === "7d"
      ? d.toLocaleDateString(undefined, { weekday: "short", day: "numeric" })
      : d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  };
}

export function Charts({ tick }: { tick: number }) {
  const [range, setRange] = useState<Range>("1h");
  const [data, setData] = useState<SeriesResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastFetch = useRef(0);

  const load = (r: Range) =>
    api.series(r).then(
      (s) => { setData(s); setError(null); lastFetch.current = Date.now(); },
      (e: Error) => setError(e.message),
    );

  useEffect(() => {
    load(range);
    const id = window.setInterval(() => load(range), 60000);
    return () => window.clearInterval(id);
  }, [range]);

  // New telemetry: refresh at most once per bucket so charts track live data cheaply.
  useEffect(() => {
    if (tick === 0 || !data) return;
    if (Date.now() - lastFetch.current >= Math.max(data.bucket_ms, 5000)) load(range);
  }, [tick]);

  const points = useMemo(() => (data && data.range === range ? withGaps(data) : []), [data, range]);
  const fmtTick = tickFormat(range);
  const domain: [number, number] | ["auto", "auto"] = data ? [data.since, Date.now()] : ["auto", "auto"];

  return (
    <Panel
      title="Real-time charts"
      description={data
        ? `Panel + generator input · averaged per ${data.bucket_ms >= 60000 ? `${data.bucket_ms / 60000} min` : `${data.bucket_ms / 1000} s`} · gaps mean no data was received`
        : undefined}
      actions={<Segmented label="Time range" value={range} options={RANGES} onChange={setRange} />}
    >
      {error && <p className="mb-2 text-sm text-bad">Could not load chart data: {error}</p>}
      {points.length === 0 && !error ? (
        <div className="flex h-44 items-center justify-center rounded-xl bg-panel-2/50 text-sm text-muted">
          No measurements in the last {range}.
        </div>
      ) : (
        <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
          {CHARTS.map((c) => (
            <figure key={c.key} className="min-w-0">
              <figcaption className="mb-2 flex items-center justify-between text-xs text-muted">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-text">
                  <span className="size-2 rounded-full" style={{ background: c.color }} />
                  {c.title}
                </span>
                <span className="font-medium">{c.unit}</span>
              </figcaption>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: -8 }}>
                    <defs>
                      <linearGradient id={`fill-${c.key}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={c.color} stopOpacity={0.16} />
                        <stop offset="100%" stopColor={c.color} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="#E6ECF3" />
                    <XAxis dataKey="t" type="number" scale="time" domain={domain} tickFormatter={fmtTick}
                      tickLine={false} axisLine={{ stroke: "#CBD5E1" }} tick={{ fontSize: 11, fill: "#6B7A8C" }} minTickGap={48} />
                    <YAxis tickLine={false} axisLine={false} width={52} tick={{ fontSize: 11, fill: "#6B7A8C" }}
                      tickFormatter={(v: number) => v.toFixed(c.digits > 2 ? 2 : c.digits)} domain={["auto", "auto"]} />
                    <Tooltip
                      cursor={{ stroke: "#9AA6B2", strokeDasharray: "3 3" }}
                      contentStyle={{ background: "var(--panel)", border: "1px solid var(--line)", borderRadius: 8, fontSize: 12, boxShadow: "0 4px 12px rgba(31,42,55,0.08)" }}
                      labelStyle={{ color: "var(--muted)" }}
                      itemStyle={{ color: "var(--text)", fontWeight: 600 }}
                      labelFormatter={(t) => new Date(Number(t)).toLocaleString()}
                      formatter={(v) => [v == null ? "—" : `${Number(v).toFixed(c.digits)} ${c.unit}`, c.title]}
                    />
                    <Area type="monotone" dataKey={c.key} stroke={c.color} strokeWidth={2} fill={`url(#fill-${c.key})`}
                      dot={false} activeDot={{ r: 4, stroke: "#fff", strokeWidth: 2, fill: c.color }}
                      connectNulls={false} isAnimationActive animationDuration={300} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </figure>
          ))}
        </div>
      )}
    </Panel>
  );
}
