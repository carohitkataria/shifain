import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Chip, Empty, PageHead } from "@/components/hospital-portal/ui";
import { portalData } from "@/lib/hospital-portal-session";
import { shortDate } from "@/lib/hospital-work-rules";
import type { HospitalCase } from "@/lib/hospital-work";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";

export const dynamic = "force-dynamic";

function state(item: HospitalCase): { text: string; tone: "warn" | "leaf" | "muted" | "brand"; order: number } {
  const visa = item.visa!;
  if (visa.letter.status === "done") return { text: visa.done === visa.total ? "e-Visa granted" : "Letter in, with Shifain", tone: "leaf", order: 2 };
  if (visa.letter.status === "rejected") return { text: "Letter sent back", tone: "warn", order: 0 };
  if (visa.hospitalTurn) return { text: "Your letter is due", tone: "warn", order: 0 };
  return { text: "Patient sending documents", tone: "muted", order: 1 };
}

export default async function HospitalVisaPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const { scope, cases } = await portalData(locale);
  const base = `/${locale}/portal/hospital/cases`;
  const rows = cases
    .filter((item) => item.stage === "ours" && item.visa)
    .map((item) => ({ item, state: state(item) }))
    .sort((a, b) => a.state.order - b.state.order || (a.item.arrival ?? "9").localeCompare(b.item.arrival ?? "9"));
  const many = scope.hospitals.length > 1;

  return (
    <>
      <PageHead
        title="Visa letters"
        lead="India's e-Medical visa needs a letter from the treating hospital, on its letterhead, naming the patient as in the passport, the passport number and the treatment dates (attendants too). Shifain asks for it once the patient's own documents are in, then files the visa."
      />
      {rows.length === 0 ? (
        <Empty title="No visa letters needed right now">They appear here for your accepted patients whose visa Shifain files.</Empty>
      ) : (
        <ul className="space-y-3">
          {rows.map(({ item, state: s }) => (
            <li key={item.requestId}>
              <Link
                href={`${base}/${encodeURIComponent(item.reference)}?r=${encodeURIComponent(item.requestId)}#visa`}
                className="group flex items-center gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line transition-shadow duration-150 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:p-5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-extrabold text-ink">{item.patientName}</p>
                    <Chip tone={s.tone}>{s.text}</Chip>
                  </div>
                  <p className="mt-1 text-sm text-ink-soft">
                    {[item.country, `Visa steps ${item.visa!.done} of ${item.visa!.total}`, item.arrival ? `arrives ${shortDate(item.arrival)}` : null, many ? item.branchName : null].filter(Boolean).join(" · ")}
                  </p>
                  {/* A thin bar for the checklist, with the number in text for screen readers above. */}
                  <div aria-hidden="true" className="mt-2 h-1.5 max-w-xs overflow-hidden rounded-full bg-surface-muted">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${Math.round((item.visa!.done / item.visa!.total) * 100)}%` }} />
                  </div>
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
