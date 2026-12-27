import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { Note, Seg } from "@/components/console/ui";
import { TreatmentGuide } from "@/components/TreatmentGuide";
import { isAuthenticated } from "@/lib/auth";
import { listDiseases } from "@/lib/catalogue";
import type { Locale } from "@/lib/i18n";
import { GUIDE_REVIEWS, GUIDES } from "@/lib/treatment-guides";

export const dynamic = "force-dynamic";

const LANGS: { key: Locale; label: string }[] = [
  { key: "en", label: "English" },
  { key: "ru", label: "Russian" },
  { key: "uz", label: "Uzbek" },
  { key: "oz", label: "Uzbek (Cyrillic)" },
];

/** The treatment guides as patients would see them, reviewed or not. The site shows only reviewed ones. */
export default async function GuidesPage({ searchParams }: { searchParams: Promise<{ code?: string; lang?: string }> }) {
  if (!(await isAuthenticated())) redirect("/admin/login");
  const query = await searchParams;
  const diseases = await listDiseases();
  const guide = GUIDES.find((item) => item.code === query.code) ?? GUIDES[0];
  const locale = LANGS.find((item) => item.key === query.lang)?.key ?? "en";
  const review = GUIDE_REVIEWS[guide.code] ?? null;
  const nameOf = (code: string) => diseases.find((item) => item._id === code)?.name.en ?? code;
  const href = (code: string, lang: string) => `/admin/diseases/guides?code=${code}&lang=${lang}`;
  const done = GUIDES.filter((item) => GUIDE_REVIEWS[item.code]).length;

  return (
    <AdminShell title="Treatment guides" subtitle={`${GUIDES.length} guides · ${done} reviewed by a doctor and on the site`}>
      <div className="grid gap-5 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav aria-label="Guides" className="flex flex-col gap-1">
          <Link href="/admin/diseases" className="mb-2 text-sm font-semibold text-brand hover:underline">
            &larr; Diseases
          </Link>
          {GUIDES.map((item) => (
            <Link
              key={item.code}
              href={href(item.code, locale)}
              aria-current={item.code === guide.code ? "page" : undefined}
              className={`rounded-xl px-3 py-2 text-sm ${item.code === guide.code ? "bg-white font-bold text-ink ring-1 ring-line" : "text-ink-soft hover:bg-white"}`}
            >
              {nameOf(item.code)}
              <small className="block text-xs font-normal text-ink-muted">{GUIDE_REVIEWS[item.code] ? "Reviewed, on the site" : "Draft, not on the site"}</small>
            </Link>
          ))}
        </nav>
        <div className="min-w-0">
          <div className="mb-4 flex flex-col gap-3">
            <Seg label="Language" items={LANGS.map((item) => ({ label: item.label, href: href(guide.code, item.key), on: item.key === locale }))} />
            {review ? null : <Note>Draft. Patients cannot see this guide until a doctor has reviewed it.</Note>}
          </div>
          <article className="max-w-3xl rounded-2xl border border-line bg-white p-5 sm:p-8" lang={locale}>
            <TreatmentGuide guide={guide} review={review} locale={locale} />
          </article>
        </div>
      </div>
    </AdminShell>
  );
}
