import Link from "next/link";
import { ArrowRight, CalendarDays } from "lucide-react";
import { Card, Empty, Kpi, PageHead, dueWords } from "@/components/hospital-portal/ui";
import { TaskList } from "@/components/hospital-portal/TaskList";
import { branchName, portalData } from "@/lib/hospital-portal-session";
import { agendaOf, shortDate } from "@/lib/hospital-work-rules";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";

export const dynamic = "force-dynamic";

const plusDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export default async function HospitalOverviewPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const { user, scope, cases, visits, tasks, today, now } = await portalData(locale);
  const base = `/${locale}/portal/hospital`;
  const toAnswer = cases.filter((item) => item.stage === "to-answer" || item.stage === "answer-again").length;
  const patients = cases.filter((item) => item.stage === "ours");
  const letters = tasks.filter((task) => task.kind === "visa-letter").length;
  const week = agendaOf(cases, visits, today, plusDays(today, 14));
  const many = scope.hospitals.length > 1;

  return (
    <>
      <PageHead title={`Welcome, ${user.name}`} lead="What needs your team today: new cases to answer, visa letters, and the patients arriving at your hospitals." />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi value={toAnswer} label="Cases to answer" href={`${base}/cases?tab=action`} tone="warn" />
        <Kpi value={letters} label="Visa letters due" href={`${base}/visa`} tone="warn" />
        <Kpi value={patients.length} label="Your patients" href={`${base}/cases?tab=patients`} />
        <Kpi value={week.length} label="Next 14 days" href={`${base}/schedule`} />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card
          title="Needs your attention"
          action={
            tasks.length > 6 ? (
              <Link href={`${base}/tasks`} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand hover:underline">
                All {tasks.length} tasks <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            ) : undefined
          }
        >
          {tasks.length ? (
            <TaskList tasks={tasks.slice(0, 6)} base={base} scope={scope} showBranch={many} now={now} />
          ) : (
            <Empty title="Nothing waiting on you">New cases appear here as soon as a Shifain coordinator sends them to your hospital.</Empty>
          )}
        </Card>

        <Card title="Coming up" action={<Link href={`${base}/schedule`} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand hover:underline">Schedule <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>}>
          {week.length ? (
            <ol className="space-y-3">
              {week.slice(0, 8).map((entry) => (
                <li key={entry.id} className="flex gap-3">
                  <div className="w-16 flex-none rounded-xl bg-brand-tint px-2 py-1.5 text-center">
                    <p className="text-xs font-bold uppercase text-brand-deep">{shortDate(entry.date).split(" ")[0]}</p>
                    <p className="text-sm font-extrabold text-ink">{shortDate(entry.date).split(" ").slice(1).join(" ")}</p>
                  </div>
                  <div className="min-w-0 pt-0.5">
                    <p className="text-sm font-bold text-ink">
                      {entry.label}
                      {entry.time ? <span className="font-semibold text-ink-soft"> · {entry.time}</span> : null}
                    </p>
                    <p className="truncate text-sm text-ink-soft">
                      {[entry.reference ? `Case ${entry.reference}` : null, entry.detail, many ? branchName(scope, entry.hospitalId) : null].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <Empty title="Nothing scheduled in the next two weeks">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays aria-hidden="true" className="h-4 w-4" /> Admissions, procedures and doctor visits show here once dated.
              </span>
            </Empty>
          )}
        </Card>
      </div>

      {toAnswer ? (
        <p className="mt-6 text-sm text-ink-soft">
          Shifain promises patients a reply within 48 hours.{" "}
          {(() => {
            const first = tasks.find((task) => task.kind === "reply");
            const due = first ? dueWords(first.due, now) : null;
            return due ? <b className={due.late ? "text-red-700" : "text-ink"}>Your oldest open case is {due.text}.</b> : null;
          })()}
        </p>
      ) : null}
    </>
  );
}
