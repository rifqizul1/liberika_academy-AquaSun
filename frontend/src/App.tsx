import { useEffect, useState } from "react";
import { Cpu, LayoutDashboard, ScrollText, SlidersHorizontal, Sun, Wifi, WifiOff, type LucideIcon } from "lucide-react";
import { useLive, type LiveState } from "./useLive";
import { Dashboard } from "./pages/Dashboard";
import { History } from "./pages/History";
import { Settings } from "./pages/Settings";
import { Dot } from "./components/ui";

const PAGES: Record<string, { label: string; short: string; icon: LucideIcon }> = {
  dashboard: { label: "Dashboard", short: "Dashboard", icon: LayoutDashboard },
  history: { label: "History & Export", short: "History", icon: ScrollText },
  settings: { label: "Device Settings", short: "Settings", icon: SlidersHorizontal },
};
type Page = "dashboard" | "history" | "settings";
const PAGE_KEYS = Object.keys(PAGES) as Page[];

function currentPage(): Page {
  const h = location.hash.replace("#/", "") as Page;
  return h in PAGES ? h : "dashboard";
}

function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex size-9 items-center justify-center rounded-xl bg-linear-to-br from-sun-light to-sun text-white shadow-sm">
        <Sun className="size-5" strokeWidth={2.25} />
      </div>
      <div className="leading-tight">
        <div className="text-[17px] font-semibold tracking-tight">AquaSun</div>
        {!compact && <div className="text-[11px] text-muted">Solar tracking & energy</div>}
      </div>
    </div>
  );
}

function Pill({ ok, title, children }: { ok: boolean; title?: string; children: React.ReactNode }) {
  return (
    <span title={title}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${
        ok ? "bg-accent/10 text-accent ring-accent/20" : "bg-panel-2 text-muted ring-line"
      }`}>
      {children}
    </span>
  );
}

function DevicePill({ live }: { live: LiveState }) {
  return (
    <Pill ok={live.online} title={live.latest ? `Device ${live.latest.device_id}` : "No data received yet"}>
      <Dot tone={live.online ? "ok" : "muted"} pulse={live.online} />
      <Cpu className="size-3.5" />
      ESP32 {live.online ? "Online" : "Offline"}
    </Pill>
  );
}

function LinkPill({ live }: { live: LiveState }) {
  const ok = live.link === "live";
  return (
    <Pill ok={ok} title={ok ? "Live updates via WebSocket" : "Reconnecting to backend…"}>
      {ok ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />}
      {ok ? "Live" : live.link === "connecting" ? "Connecting…" : "Reconnecting…"}
    </Pill>
  );
}

function navClass(active: boolean) {
  return `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
    active ? "bg-accent-soft text-accent-strong" : "text-muted hover:bg-panel-2 hover:text-text"
  }`;
}

export default function App() {
  const live = useLive();
  const [page, setPage] = useState<Page>(currentPage);

  useEffect(() => {
    const onHash = () => setPage(currentPage());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return (
    <div className="min-h-dvh overflow-x-clip">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-panel lg:flex">
        <div className="px-6 py-6"><Logo /></div>
        <nav className="flex-1 space-y-1 px-3" aria-label="Main">
          {PAGE_KEYS.map((p) => {
            const { label, icon: Icon } = PAGES[p];
            return (
              <a key={p} href={`#/${p}`} aria-current={page === p ? "page" : undefined} className={navClass(page === p)}>
                <Icon className="size-[18px]" />
                {label}
              </a>
            );
          })}
        </nav>
        <div className="m-3 rounded-xl bg-sun-soft p-4 text-xs text-muted ring-1 ring-sun-light/40">
          <div className="mb-1 font-medium text-text">{live.latest?.device_id ?? "No device yet"}</div>
          ESP32 · INA226 · 2× LDR · Servo · DC generator
          {live.latest?.firmware_version && <div className="mt-2">Firmware {live.latest.firmware_version}</div>}
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 border-b bg-bg/85 backdrop-blur">
          <div className="hidden h-16 items-center justify-between gap-4 px-8 lg:flex">
            <h1 className="text-xl font-semibold tracking-tight">{PAGES[page].label}</h1>
            <div className="flex items-center gap-2">
              <LinkPill live={live} />
              <DevicePill live={live} />
            </div>
          </div>
          <div className="flex h-14 items-center justify-between gap-2 px-4 lg:hidden">
            <Logo compact />
            <DevicePill live={live} />
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 pt-4 pb-28 sm:px-6 lg:px-8 lg:pt-6 lg:pb-10">
          {page !== "dashboard" && <h1 className="mb-4 text-lg font-semibold tracking-tight lg:hidden">{PAGES[page].label}</h1>}
          {page === "dashboard" && <Dashboard live={live} />}
          {page === "history" && <History />}
          {page === "settings" && <Settings />}
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t bg-panel/95 backdrop-blur lg:hidden" aria-label="Main">
        <div className="mx-auto grid max-w-lg grid-cols-3">
          {PAGE_KEYS.map((p) => {
            const { short, icon: Icon } = PAGES[p];
            const active = page === p;
            return (
              <a key={p} href={`#/${p}`} aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${active ? "text-accent" : "text-muted"}`}>
                <span className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${active ? "bg-accent-soft" : ""}`}>
                  <Icon className="size-5" />
                </span>
                {short}
              </a>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
