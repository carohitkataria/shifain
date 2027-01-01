import { Card, Empty, PageHead } from "@/components/hospital-portal/ui";
import { TaskList } from "@/components/hospital-portal/TaskList";
import { portalData } from "@/lib/hospital-portal-session";
import type { TaskKind } from "@/lib/hospital-work-rules";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";

export const dynamic = "force-dynamic";

const GROUPS: { title: string; kinds: TaskKind[]; lead: string }[] = [
  { title: "Cases to answer", kinds: ["reply", "reply-again"], lead: "Patients are promised a reply within 48 hours of the case reaching you." },
  { title: "Visa", kinds: ["visa-letter"], lead: "The e-Medical visa is filed only once your invitation letter is in." },
  { title: "Your patients", kinds: ["assign-doctor", "set-dates"], lead: "Accepted patients need a treating doctor and their admission and procedure dates." },
  { title: "Doctor visits", kinds: ["confirm-visit"], lead: "Visits patients booked with your doctors, waiting for you to confirm." },
];

export default async function HospitalTasksPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const { scope, tasks, now } = await portalData(locale);
  const base = `/${locale}/portal/hospital`;

  return (
    <>
      <PageHead title="Tasks" lead="Everything your hospital owes Shifain's patients right now, soonest first. A task disappears as soon as it is done." />
      {tasks.length === 0 ? (
        <Empty title="All done">Nothing is waiting on your team.</Empty>
      ) : (
        <div className="space-y-6">
          {GROUPS.map((group) => {
            const list = tasks.filter((task) => group.kinds.includes(task.kind));
            if (list.length === 0) return null;
            return (
              <Card key={group.title} title={`${group.title} (${list.length})`}>
                <p className="-mt-2 mb-3 text-sm text-ink-soft">{group.lead}</p>
                <TaskList tasks={list} base={base} scope={scope} showBranch={scope.hospitals.length > 1} now={now} />
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
