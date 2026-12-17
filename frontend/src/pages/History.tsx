import { useEffect, useState } from "react";
import { api, type HistoryResponse, type RangeFilter } from "../api";
import { fmt, fmtDateTime } from "../format";
import { Download } from "lucide-react";
import { Panel, btnOutline, btnPrimary } from "../components/ui";

const PAGE_SIZES = [25, 50, 100, 250];

/** "2026-12-16T08:30" (datetime-local, browser time) -> ISO with offset. */
function toIso(local: string): string | undefined {
  if (!local) return undefined;
  const d = new Date(local);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

export function History() {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [filter, setFilter] = useState<RangeFilter>({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    api.history(filter, page, pageSize)
      .then((d) => { setData(d); setError(null); })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [filter, page, pageSize]);

  const invalidRange = !!start && !!end && new Date(start) > new Date(end);
  const apply = (e: React.FormEvent) => {
    e.preventDefault();
    if (invalidRange) return;
    setFilter({ start: toIso(start), end: toIso(end) });
    setPage(1);
  };
  const clear = () => { setStart(""); setEnd(""); setFilter({}); setPage(1); };
  const pages = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1;

  return (
    <div className="space-y-4 lg:space-y-6">
      <Panel title="Filter" description="Pick a time window, then browse or export the measurements">
        <form onSubmit={apply} className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted">
            From (date & time)
            <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted">
            To (date & time)
            <input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
          <button type="submit" disabled={invalidRange}
            className={btnPrimary}>Apply</button>
          <button type="button" onClick={clear} className={btnOutline}>Clear</button>
          <a href={api.csvUrl(filter)} download
            className={`${btnOutline} ml-auto text-accent`}>
            <Download className="size-4" aria-hidden />
            Export CSV{data ? ` (${data.total.toLocaleString()} rows)` : ""}
          </a>
        </form>
        {invalidRange && <p className="mt-2 text-sm text-bad">“From” must be before “To”.</p>}
      </Panel>

      <Panel
        title="Measurements"
        actions={
          <label className="flex items-center gap-2 text-xs font-medium text-muted">
            Rows per page
            <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>
              {PAGE_SIZES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
        }
      >
        {error && <p className="mb-2 text-sm text-bad">Could not load history: {error}</p>}
        <div className="-mx-4 overflow-x-auto sm:-mx-5">
          <table className="w-full min-w-[860px] text-sm [&_td:first-child]:pl-4 [&_th:first-child]:pl-4 sm:[&_td:first-child]:pl-5 sm:[&_th:first-child]:pl-5 [&_td:last-child]:pr-4 [&_th:last-child]:pr-4 sm:[&_td:last-child]:pr-5 sm:[&_th:last-child]:pr-5">
            <thead>
              <tr className="border-y border-line bg-panel-2/60 text-left text-xs text-muted">
                <th className="py-2.5 pr-3 font-medium">Timestamp</th>
                <th className="py-2.5 pr-3 text-right font-medium">Voltage (V)</th>
                <th className="py-2.5 pr-3 text-right font-medium">Current (A)</th>
                <th className="py-2.5 pr-3 text-right font-medium">Power (W)</th>
                <th className="py-2.5 pr-3 text-right font-medium" title="Energy produced since the previous row">Energy Δ (Wh)</th>
                <th className="py-2.5 pr-3 text-right font-medium" title="Device energy counter since its last boot">Energy since boot (Wh)</th>
                <th className="py-2.5 pr-3 text-right font-medium">LDR 1</th>
                <th className="py-2.5 pr-3 text-right font-medium">LDR 2</th>
                <th className="py-2.5 text-right font-medium">Servo (°)</th>
              </tr>
            </thead>
            <tbody className={loading ? "opacity-60" : ""}>
              {data?.rows.map((r) => (
                <tr key={r.id} className="num border-b border-line/70 transition-colors hover:bg-accent-soft/50">
                  <td className="whitespace-nowrap py-2 pr-3 font-medium">{fmtDateTime(r.ts)}</td>
                  <td className="py-2 pr-3 text-right">{fmt(r.voltage, 3)}</td>
                  <td className="py-2 pr-3 text-right">{fmt(r.current, 4)}</td>
                  <td className="py-2 pr-3 text-right">{fmt(r.power, 3)}</td>
                  <td className="py-2 pr-3 text-right">{fmt(r.energy_delta_wh, 5)}</td>
                  <td className="py-2 pr-3 text-right">{fmt(r.energy_wh, 4)}</td>
                  <td className="py-2 pr-3 text-right">{r.ldr_1}</td>
                  <td className="py-2 pr-3 text-right">{r.ldr_2}</td>
                  <td className="py-2 text-right">{r.servo_angle}</td>
                </tr>
              ))}
              {data && data.rows.length === 0 && (
                <tr><td colSpan={9} className="py-10 text-center text-muted">No measurements in this range.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted">Voltage, current and power are the combined input of the solar panel and DC generator. “—” = INA226 was not responding for that sample (no value recorded).</p>
        <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pagination">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)}
            className={btnOutline}>← Newer</button>
          <span className="text-muted">Page <span className="num">{page}</span> of <span className="num">{pages}</span></span>
          <button disabled={page >= pages} onClick={() => setPage(page + 1)}
            className={btnOutline}>Older →</button>
        </nav>
      </Panel>
    </div>
  );
}
