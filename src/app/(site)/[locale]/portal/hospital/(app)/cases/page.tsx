import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Empty, PageHead, StageChip, Tabs } from "@/components/hospital-portal/ui";
import { portalData } from "@/lib/hospital-portal-session";
import { isOpenStage, shortDate } from "@/lib/hospital-work-rules";
import type { HospitalCase } from "@/lib/hospital-work";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";

export const dynamic = "force-dynamic";

const TABS = {
  action: { label: "To answer", keep: (item: HospitalCase) => item.stage === "to-answer" || item.stage === "answer-again" },
  patients: { label: "Your patients", keep: (item: HospitalCase) => item.stage === "ours" },
  open: { label: "All open", keep: (item: HospitalCase) => isOpenStage(item.stage) },
  all: { label: "All", keep: () => true },
} as const;
type TabKey = keyof typeof TABS;

export default async function HospitalCasesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ tab?: string; h?: string }> }) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const query = await searchParams;
  const { scope, cases } = await portalData(locale);
  const base = `/${locale}/portal/hospital/cases`;
  const tab: TabKey = query.tab && query.tab in TABS ? (query.tab as TabKey) : "open";
  const branch = query.h && scope.ids.includes(query.h) ? query.h : null;
  const inBranch = branch ? cases.filter((item) => item.hospitalId === branch) : cases;
  const shown = inBranch.filter(TABS[tab].keep);
  const href = (next: { tab?: string; h?: string | null }) => {
    const params = new URLSearchParams();
    params.set("tab", next.tab ?? tab);
    const h = next.h === undefined ? branch : next.h;
    if (h) params.set("h", h);
    return `${base}?${params}`;
  };
  const many = scope.hospitals.length > 1;

  return (
    <>
      <PageHead title="Cases" lead="Cases a Shifain coordinator has checked and sent to you. The patient's name and contact details are shared once they accept your price." />

      <Tabs
        label="Filter cases"
        current={tab}
        items={(Object.keys(TABS) as TabKey[]).map((key) => ({ key, label: TABS[key].label, href: href({ tab: key }), count: inBranch.filter(TABS[key].keep).length }))}
      />

      {many ? (
        <form className="mb-5 flex flex-wrap items-end gap-2" action={base}>
          <input type="hidden" name="tab" value={tab} />
          <label className="min-w-0 flex-1 sm:max-w-sm">
            <span className="mb-1.5 block text-sm font-semibold text-ink">Hospital</span>
            <select name="h" defaultValue={branch ?? ""} className="w-full min-h-11 rounded-xl border border-line bg-white px-3 text-base text-ink sm:text-sm">
              <option value="">All {scope.hospitals.length} hospitals</option>
              {scope.hospitals.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.name}, {item.city}
                </option>
              ))}
            </select>
          </label>
          <button className="inline-flex min-h-11 items-center rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink hover:border-brand">Show</button>
        </form>
      ) : null}

      {shown.length === 0 ? (
        <Empty title={tab === "action" ? "No cases waiting for a reply" : "No cases here yet"}>
          When a coordinator sends a case to {branch ? "this hospital" : "your hospital"}, it appears here and you are emailed a link as well.
        </Empty>
      ) : (
        <ul className="space-y-3">
          {shown.map((item) => (
            <li key={item.requestId}>
              <Link
                href={`${base}/${encodeURIComponent(item.reference)}?r=${encodeURIComponent(item.requestId)}`}
                className="group flex items-center gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line transition-shadow duration-150 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:p-5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-extrabold text-ink">{item.patientName ?? `Case ${item.requestId.toUpperCase()}`}</p>
                    <StageChip stage={item.stage} />
                  </div>
                  <p className="mt-1 text-sm text-ink-soft">
                    {[item.age ? `Age ${item.age}` : null, item.sex, item.country].filter(Boolean).join(", ")}
                    {item.summary ? ` · ${item.summary}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {[many ? item.branchName : null, item.sentAt ? `Sent ${shortDate(item.sentAt)}` : null, item.arrival ? `Arrives ${shortDate(item.arrival)}` : null].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <ChevronRight aria-hidden="true" className="h-5 w-5 flex-none text-ink-muted group-hover:text-brand" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
