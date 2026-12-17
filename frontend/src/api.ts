// Types and REST client. Field names match the firmware JSON and the DB schema.

export type TrackingDirection = "hold" | "toward_ldr1" | "toward_ldr2" | "limit" | "disabled";

export interface Telemetry {
  id: number;
  device_id: string;
  ts: number;
  timestamp: string;
  device_time: string | null;
  boot_id: number;
  uptime_ms: number;
  voltage: number | null;
  current: number | null;
  power: number | null;
  shunt_voltage_mv: number | null;
  energy_wh: number;
  energy_delta_wh: number;
  ldr_1: number;
  ldr_2: number;
  ldr_diff: number;
  servo_angle: number;
  tracking_direction: TrackingDirection;
  tracking_status: boolean;
  wifi_connected: boolean;
  rssi: number | null;
  ina226_status: boolean;
  config_version: number;
  firmware_version: string | null;
}

export interface LatestResponse {
  device_id: string;
  online: boolean;
  stale_after_ms: number;
  server_time: string;
  latest: Telemetry | null;
  previous: Telemetry | null;
}

export type Range = "1h" | "6h" | "24h" | "7d";

export interface SeriesPoint {
  t: number;
  voltage: number | null;
  current: number | null;
  power: number | null;
  energy_wh: number;
}

export interface SeriesResponse {
  range: Range;
  bucket_ms: number;
  since: number;
  points: SeriesPoint[];
}

export interface StatsResponse {
  timezone: string;
  energy_today_wh: number;
  energy_week_wh: number;
  energy_month_wh: number;
  energy_total_wh: number;
  today: {
    peak_power: number | null;
    avg_power: number | null;
    avg_voltage: number | null;
    avg_current: number | null;
    samples: number;
  };
}

export interface HistoryResponse {
  total: number;
  page: number;
  page_size: number;
  rows: Telemetry[];
}

export interface DeviceConfig {
  telemetry_interval_ms: number;
  servo_min_angle: number;
  servo_max_angle: number;
  servo_initial_angle: number;
  servo_step: number;
  servo_update_interval_ms: number;
  ldr_tolerance: number;
  ldr_samples: number;
  ldr_inverted: boolean;
  servo_reversed: boolean;
  tracking_enabled: boolean;
}

export interface ConfigResponse {
  config_version: number;
  config: DeviceConfig;
  is_default: boolean;
  device_config_version: number | null;
  admin_token_required: boolean;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init);
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, detail);
  }
  return res.json() as Promise<T>;
}

export interface RangeFilter {
  start?: string; // ISO 8601 with offset
  end?: string;
}

function query(params: Record<string, string | number | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
}

export const api = {
  latest: () => request<LatestResponse>("/api/latest"),
  series: (range: Range) => request<SeriesResponse>(`/api/series${query({ range })}`),
  stats: () => request<StatsResponse>("/api/stats"),
  history: (f: RangeFilter, page: number, pageSize: number) =>
    request<HistoryResponse>(`/api/history${query({ ...f, page, page_size: pageSize })}`),
  csvUrl: (f: RangeFilter) => `/api/history.csv${query({ ...f })}`,
  config: () => request<ConfigResponse>("/api/config"),
  saveConfig: (cfg: DeviceConfig, adminToken: string) =>
    request<{ config_version: number }>("/api/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json", "X-Admin-Token": adminToken },
      body: JSON.stringify(cfg),
    }),
};
