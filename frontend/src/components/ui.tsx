import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, OctagonAlert, type LucideIcon } from "lucide-react";

export const cardClass = "rounded-2xl bg-panel ring-1 ring-line card-shadow";
export const btnPrimary =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent/85 disabled:pointer-events-none disabled:opacity-50";
export const btnOutline =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-line bg-panel px-3.5 text-sm font-medium transition-colors hover:bg-panel-2 disabled:pointer-events-none disabled:opacity-50";

export function Panel({ title, description, actions, children, className = "" }: {
  title?: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`${cardClass} p-4 sm:p-5 ${className}`}>
      {(title || actions) && (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h2 className="text-[15px] font-semibold leading-snug">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}

/** Rounded icon tile tinted with the given colour (EcoCom sensor-card style). */
export function IconTile({ icon: Icon, color }: { icon: LucideIcon; color: string }) {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl"
      style={{ background: `color-mix(in srgb, ${color} 12%, white)`, color }}>
      <Icon className="size-[18px]" />
    </span>
  );
}

export type Tone = "ok" | "warn" | "bad" | "muted";

const toneClass: Record<Tone, string> = {
  ok: "bg-ok",
  warn: "bg-warn",
  bad: "bg-bad",
  muted: "bg-offline",
};

export function Dot({ tone, pulse = false }: { tone: Tone; pulse?: boolean }) {
  return (
    <span aria-hidden className="relative flex size-2 shrink-0">
      {pulse && <span className={`absolute inline-flex size-full animate-ping rounded-full opacity-60 ${toneClass[tone]}`} />}
      <span className={`relative inline-flex size-2 rounded-full ${toneClass[tone]}`} />
    </span>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T;
  options: readonly T[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex w-full rounded-xl bg-panel-2 p-1 sm:w-auto">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={value === o}
          onClick={() => onChange(o)}
          className={`flex-1 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors sm:flex-none ${
            value === o ? "bg-panel font-semibold text-accent shadow-sm ring-1 ring-accent/25" : "text-muted hover:text-text"
          }`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

const NOTICE: Record<Tone, { cls: string; icon: LucideIcon }> = {
  ok: { cls: "bg-accent-soft text-accent-strong ring-accent/20", icon: CheckCircle2 },
  warn: { cls: "bg-sun-soft text-sun-strong ring-sun-light/60", icon: AlertTriangle },
  bad: { cls: "bg-red-50 text-red-700 ring-red-200", icon: OctagonAlert },
  muted: { cls: "bg-panel-2 text-muted ring-line", icon: Info },
};

export function Notice({ tone = "warn", children }: { tone?: Tone; children: ReactNode }) {
  const { cls, icon: Icon } = NOTICE[tone];
  return (
    <div role="status" className={`flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 text-sm ring-1 ${cls}`}>
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
