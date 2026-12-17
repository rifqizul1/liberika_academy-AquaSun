import { useEffect, useRef, useState } from "react";
import { api, type StatsResponse } from "../api";
import type { LiveState } from "../useLive";
import { Charts } from "../components/Charts";
import { EnergyStats } from "../components/EnergyStats";
import { MetricCards } from "../components/MetricCards";
import { StatusPanel } from "../components/StatusPanel";
import { TrackingPanel } from "../components/TrackingPanel";
import { Notice } from "../components/ui";

export function Dashboard({ live }: { live: LiveState }) {
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);
  const lastStats = useRef(0);

  const loadStats = () =>
    api.stats().then(
      (s) => { setStats(s); setStatsError(null); lastStats.current = Date.now(); },
      (e: Error) => setStatsError(e.message),
    );

  useEffect(() => {
    loadStats();
    const id = window.setInterval(loadStats, 60000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (live.tick > 0 && Date.now() - lastStats.current >= 10000) loadStats();
  }, [live.tick]);

  return (
    <div className="space-y-4 lg:space-y-6">
      {live.error && <Notice tone="bad">Backend unreachable: {live.error}</Notice>}
      {!live.error && live.latest === null && (
        <Notice>No telemetry received yet. Check that the ESP32 is powered, on Wi-Fi, and pointed at this server.</Notice>
      )}
      {live.latest && !live.online && (
        <Notice>Device offline — values below are the last received measurements, not live data.</Notice>
      )}
      <MetricCards live={live} energyTodayWh={stats?.energy_today_wh ?? null} />
      <div className="grid gap-4 lg:grid-cols-5 lg:gap-6">
        <div className="lg:col-span-2"><StatusPanel live={live} /></div>
        <div className="lg:col-span-3"><TrackingPanel t={live.latest} stale={!!live.latest && !live.online} /></div>
      </div>
      <Charts tick={live.tick} />
      <EnergyStats stats={stats} error={statsError} />
    </div>
  );
}
