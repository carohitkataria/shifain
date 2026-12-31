import Link from "next/link";
import type { ReactNode } from "react";
import { STAGE_LABEL, type CaseStage } from "@/lib/hospital-work-rules";

/** Shared pieces of the hospital portal's pages. */

export const field =
  "w-full min-h-11 rounded-xl border border-line bg-white px-3 py-2 text-base text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-tint sm:text-sm";
export const label = "mb-1.5 block text-sm font-semibold text-ink";
export const primary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-white transition-colors duration-150 hover:bg-brand-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2";
export const secondary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink transition-colors duration-150 hover:border-brand hover:text-brand-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand";

export function PageHead({ title, lead, action }: { title: string; lead?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{title}</h1>
        {lead ? <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-soft">{lead}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Card({ title, id, action, children, className = "" }: { title?: string; id?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={id && title ? `${id}-title` : undefined} className={`scroll-mt-24 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line sm:p-6 ${className}`}>
      {title ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 id={id ? `${id}-title` : undefined} className="text-lg font-extrabold text-ink">
            {title}
          </h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

const STAGE_TONE: Record<CaseStage, string> = {
  "to-answer": "bg-saffron-tint text-[#a65a07] ring-saffron/30",
  "answer-again": "bg-saffron-tint text-[#a65a07] ring-saffron/30",
  replied: "bg-brand-tint text-brand-deep ring-brand/20",
  ours: "bg-leaf-tint text-[#1f6b31] ring-leaf/30",
  lost: "bg-surface-muted text-ink-muted ring-line",
  declined: "bg-surface-muted text-ink-muted ring-line",
};

export function StageChip({ stage }: { stage: CaseStage }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${STAGE_TONE[stage]}`}>{STAGE_LABEL[stage]}</span>;
}

export function Chip({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "brand" | "leaf" | "warn" | "danger" }) {
  const tones = {
    muted: "bg-surface-muted text-ink-soft ring-line",
    brand: "bg-brand-tint text-brand-deep ring-brand/20",
    leaf: "bg-leaf-tint text-[#1f6b31] ring-leaf/30",
    warn: "bg-saffron-tint text-[#a65a07] ring-saffron/30",
    danger: "bg-red-50 text-red-700 ring-red-200",
  };
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${tones[tone]}`}>{children}</span>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-white px-5 py-10 text-center">
      <p className="font-bold text-ink">{title}</p>
      {children ? <div className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-ink-soft">{children}</div> : null}
    </div>
  );
}

export function Notice({ tone, children }: { tone: "ok" | "error"; children: ReactNode }) {
  return tone === "ok" ? (
    <p role="status" className="mb-5 rounded-xl bg-leaf-tint px-4 py-3 text-sm font-semibold text-[#1f6b31]">
      {children}
    </p>
  ) : (
    <p role="alert" className="mb-5 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
      {children}
    </p>
  );
}

/** Filter tabs as links, so each view has its own address and the back button works. */
export function Tabs({ items, current, label: name }: { items: { key: string; label: string; href: string; count?: number }[]; current: string; label: string }) {
  return (
    <nav aria-label={name} className="-mx-1 mb-5 flex gap-1 overflow-x-auto px-1 pb-1">
      {items.map((item) => (
        <Link
          key={item.key}
          href={item.href}
          aria-current={item.key === current ? "page" : undefined}
          className={`inline-flex min-h-11 flex-none items-center gap-2 rounded-xl px-3.5 text-sm font-semibold ring-1 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${item.key === current ? "bg-ink text-white ring-ink" : "bg-white text-ink-soft ring-line hover:text-brand-deep"}`}
        >
          {item.label}
          {item.count !== undefined ? <span className={`text-xs ${item.key === current ? "text-white/80" : "text-ink-muted"}`}>{item.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

export function Kpi({ value, label: name, href, tone = "default" }: { value: number; label: string; href: string; tone?: "default" | "warn" }) {
  return (
    <Link
      href={href}
      className="group rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line transition-shadow duration-150 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
    >
      <p className={`text-3xl font-extrabold tracking-tight ${tone === "warn" && value > 0 ? "text-[#a65a07]" : "text-ink"}`}>{value}</p>
      <p className="mt-1 text-sm font-semibold text-ink-soft group-hover:text-brand-deep">{name}</p>
    </Link>
  );
}

/** "in 2 days", "3 hours overdue": how a due time reads at a glance. */
export function dueWords(due: string | null, now: number): { text: string; late: boolean } | null {
  if (!due) return null;
  const at = Date.parse(due.length === 10 ? `${due}T23:59:59Z` : due);
  const hours = Math.round((at - now) / 3_600_000);
  if (hours < 0) return { text: Math.abs(hours) < 48 ? `${Math.abs(hours)} h overdue` : `${Math.round(Math.abs(hours) / 24)} days overdue`, late: true };
  return { text: hours < 48 ? `due in ${hours} h` : `due in ${Math.round(hours / 24)} days`, late: false };
}
