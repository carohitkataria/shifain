import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { getContent } from "@/lib/store";
import { isDatabaseConfigured } from "@/lib/db";
import { caseForLetterToken, loadVisa } from "@/lib/visa";
import { stateOf } from "@/lib/visa-rules";
import { VISA } from "@/lib/visa-copy";
import { t } from "@/lib/localize";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";
import { uploadLetterAction } from "./actions";

export const dynamic = "force-dynamic";
// A private link: never in search results.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Where the hospital uploads the doctor's invitation letter for a patient's
 * e-Medical visa. Reached only by the secure link emailed to the hospital's
 * international desk (valid 30 days); shows only what the letter must name.
 */
export default async function VisaLetterPage({ params, searchParams }: { params: Promise<{ locale: string; token: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { locale: raw, token } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const query = await searchParams;
  const content = await getContent();
  const reference = isDatabaseConfigured() ? await caseForLetterToken(token).catch(() => null) : null;
  const loaded = reference ? await loadVisa(reference) : null;

  return (
    <>
      <Header content={content} locale={locale} path="/visa-letter" />
      <main className="flex min-h-[60vh] items-center justify-center bg-surface-muted px-4 py-16">
        <div className="card w-full max-w-xl p-7 shadow-xl shadow-ink/5">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">{t(VISA.letter.title, locale)}</h1>
          {!loaded || query.err === "expired" ? (
            <p className="mt-4 text-ink-soft">{t(VISA.letter.expired, locale)}</p>
          ) : query.ok ? (
            <p className="mt-4 rounded-xl bg-leaf-tint px-4 py-3 font-semibold text-leaf">{t(VISA.letter.done, locale)}</p>
          ) : (
            <>
              <p className="mt-3 leading-relaxed text-ink-soft">{t(VISA.letter.lead, locale)}</p>
              <dl className="mt-5 grid grid-cols-[150px_1fr] gap-x-3 gap-y-2 rounded-xl border border-line bg-white p-4 text-sm">
                <dt className="font-semibold text-ink-muted">{t(VISA.letter.patient, locale)}</dt>
                <dd className="text-ink">{loaded.visa.details?.fullName || loaded.record.patient.name}</dd>
                <dt className="font-semibold text-ink-muted">{t(VISA.fields.nationality, locale)}</dt>
                <dd className="text-ink">{loaded.visa.details?.nationality || loaded.record.patient.country}</dd>
                <dt className="font-semibold text-ink-muted">{t(VISA.fields.passportNumber, locale)}</dt>
                <dd className="text-ink">{loaded.visa.details?.passportNumber || "—"}</dd>
                <dt className="font-semibold text-ink-muted">{t(VISA.fields.arrivalDate, locale)}</dt>
                <dd className="text-ink">{loaded.visa.details?.arrivalDate || "—"}</dd>
                <dt className="font-semibold text-ink-muted">Case</dt>
                <dd className="text-ink">{loaded.record._id}</dd>
              </dl>
              {query.err ? <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{t(VISA.badFile, locale)}</p> : null}
              {stateOf(loaded.visa, "letter").status === "done" ? <p className="mt-4 text-sm text-ink-muted">{t(VISA.letter.already, locale)}</p> : null}
              <form action={uploadLetterAction} encType="multipart/form-data" className="mt-5 flex flex-col gap-3 sm:flex-row">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="token" value={token} />
                <input type="file" name="file" required accept="application/pdf,image/jpeg,image/png" className="flex-1 rounded-xl border border-line bg-white px-3 py-2 text-sm" />
                <button className="btn btn-primary">{t(VISA.upload, locale)}</button>
              </form>
            </>
          )}
        </div>
      </main>
      <Footer content={content} locale={locale} />
    </>
  );
}
