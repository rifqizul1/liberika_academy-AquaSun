export function fmt(v: number | null | undefined, digits = 2): string {
  return v === null || v === undefined || Number.isNaN(v) ? "—" : v.toFixed(digits);
}

/** Energy with automatic Wh / kWh unit. */
export function fmtEnergy(wh: number | null | undefined): { value: string; unit: string } {
  if (wh === null || wh === undefined) return { value: "—", unit: "Wh" };
  if (Math.abs(wh) >= 1000) return { value: (wh / 1000).toFixed(3), unit: "kWh" };
  return { value: wh.toFixed(Math.abs(wh) < 10 ? 3 : 1), unit: "Wh" };
}

export function fmtAgo(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function fmtUptime(ms: number): string {
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m ${s % 60}s`;
}

export function fmtDateTime(ts: number): string {
  return new Date(ts).toLocaleString(undefined, {
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
}

export const directionLabel: Record<string, string> = {
  hold: "Holding (within tolerance)",
  toward_ldr1: "Turning toward LDR 1",
  toward_ldr2: "Turning toward LDR 2",
  limit: "At angle limit",
  disabled: "Tracking disabled",
};
