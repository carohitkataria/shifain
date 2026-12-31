import Link from "next/link";
import { Chip, Empty, Notice, PageHead, Tabs } from "@/components/hospital-portal/ui";
import { branchName, portalData } from "@/lib/hospital-portal-session";
import { agendaOf, shortDate } from "@/lib/hospital-work-rules";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";
import { portalVisitAction } from "../../actions";

export const dynamic = "force-dynamic";

const plusDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const RANGES = { week: { label: "Next 7 days", days: 7 }, month: { label: "Next 30 days", days: 30 }, quarter: { label: "Next 90 days", days: 90 } } as const;
type Range = keyof typeof RANGES;
const TONE: Record<string, "leaf" | "warn" | "brand" | "muted"> = { booked: "brand", confirmed: "leaf", done: "leaf", completed: "leaf", pending: "warn", requested: "warn" };

export default async function HospitalSchedulePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ range?: string; ok?: string }> }) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const query = await searchParams;
  const { scope, cases, visits, today } = await portalData(locale);
  const range: Range = query.range && query.range in RANGES ? (query.range as Range) : "month";
  const base = `/${locale}/portal/hospital`;
  const entries = agendaOf(cases, visits, today, plusDays(today, RANGES[range].days));
  const days = [...new Set(entries.map((entry) => entry.date))];
  const many = scope.hospitals.length > 1;
  const back = `${base}/schedule?range=${range}`;

  return (
    <>
      <PageHead title="Schedule" lead="Consultations, admissions, procedures, discharges and doctor visits for Shifain patients at your hospitals. Dates are set on each patient's case." />
      {query.ok === "visit" ? <Notice tone="ok">Visit updated. The coordinator has been told.</Notice> : null}
      <Tabs label="Date range" current={range} items={(Object.keys(RANGES) as Range[]).map((key) => ({ key, label: RANGES[key].label, href: `${base}/schedule?range=${key}` }))} />

      {days.length === 0 ? (
        <Empty title="Nothing scheduled in this period">Set admission and procedure dates on each of your patients&apos; cases, and they appear here.</Empty>
      ) : (
        <div className="space-y-6">
          {days.map((day) => (
            <section key={day} aria-labelledby={`d-${day}`}>
              <h2 id={`d-${day}`} className="mb-2 text-sm font-extrabold uppercase tracking-wider text-ink-soft">
                {day === today ? "Today · " : ""}
                {shortDate(day)}
              </h2>
              <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line">
                {entries
                  .filter((entry) => entry.date === day)
                  .map((entry) => (
                    <li key={entry.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
                      <p className="w-14 flex-none text-sm font-extrabold tabular-nums text-ink">{entry.time ?? "—"}</p>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-ink">
                          {entry.label}
                          {entry.detail ? <span className="font-semibold text-ink-soft"> · {entry.detail}</span> : null}
                        </p>
                        <p className="text-sm text-ink-soft">
                          {entry.reference ? (
                            <Link href={`${base}/cases/${encodeURIComponent(entry.reference)}`} className="font-semibold text-brand hover:underline">
                              Case {entry.reference}
                            </Link>
                          ) : null}
                          {many ? `${entry.reference ? " · " : ""}${branchName(scope, entry.hospitalId)}` : null}
                        </p>
                      </div>
                      <Chip tone={TONE[entry.status] ?? "muted"}>{entry.status === "pending" ? "proposed" : entry.status === "booked" ? "confirmed" : entry.status.replace("_", " ")}</Chip>
                      {entry.source === "visit" && (entry.status === "requested" || entry.status === "confirmed") ? (
                        <form action={portalVisitAction} className="flex gap-2">
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="id" value={entry.id.slice(2)} />
                          <input type="hidden" name="back" value={back} />
                          {entry.status === "requested" ? (
                            <button name="status" value="confirmed" className="min-h-11 rounded-xl bg-brand px-3 text-sm font-bold text-white hover:bg-brand-deep">
                              Confirm
                            </button>
                          ) : (
                            <button name="status" value="completed" className="min-h-11 rounded-xl border border-line px-3 text-sm font-semibold text-ink hover:border-brand">
                              Mark seen
                            </button>
                          )}
                          <button name="status" value="cancelled" className="min-h-11 rounded-xl border border-line px-3 text-sm font-semibold text-ink-soft hover:border-red-300 hover:text-red-700">
                            Cancel
                          </button>
                        </form>
                      ) : null}
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
