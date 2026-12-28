import type { Metadata } from "next";
import { cache } from "react";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbJsonLd, conditionJsonLd, pageMetadata, phrase } from "@/lib/seo";
import { CONDITION_TITLES, SEO } from "@/lib/seo-copy";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Icon } from "@/components/Icon";
import { getContent } from "@/lib/store";
import { getDb, isDatabaseConfigured } from "@/lib/db";
import { accreditationLabels, listSpecialties, priceBandsFor, type Disease, type MatchingRule, type Treatment } from "@/lib/catalogue";
import { doctorSpecialtyCodes, doctorsFor, hospitalsFor } from "@/lib/directory";
import { ratesForDiseases } from "@/lib/pricing";
import { resolvePrice } from "@/lib/pricing-rules";
import { HOSPITAL_COPY } from "@/lib/hospital-copy";
import { estimateFor } from "@/lib/ai/estimate";
import { TreatmentGuide } from "@/components/TreatmentGuide";
import { publishedGuide } from "@/lib/treatment-guides";
import { CONDITION_COPY } from "@/lib/directory-copy";
import { PLAN_COPY } from "@/lib/plan-copy";
import { t } from "@/lib/localize";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";

export const dynamic = "force-dynamic";

const money = (value: number) => `$${Math.round(value).toLocaleString("en-US")}`;
/** "$4,500–$7,000", or "INR 300,000" style for other currencies. */
const priceText = (currency: string | null, min: number | null, max: number | null) => {
  const amount = (value: number) => (currency === "USD" || !currency ? money(value) : `${currency} ${Math.round(value).toLocaleString("en-IN")}`);
  if (min === null) return "";
  return max !== null && max !== min ? `${amount(min)}–${amount(max)}` : amount(min);
};

/** Asked once per request: the metadata and the page both need it. */
const findDisease = cache(async (code: string) => (await getDb()).collection<Disease>("diseases").findOne({ _id: code }));

export async function generateMetadata({ params }: { params: Promise<{ locale: string; code: string }> }): Promise<Metadata> {
  const { locale: raw, code } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const [, disease] = await Promise.all([getContent(), isDatabaseConfigured() ? findDisease(code).catch(() => null) : null]);
  if (!disease) notFound();
  const name = t(disease.name, locale);
  return pageMetadata({
    locale,
    path: `/conditions/${code}`,
    title: phrase(CONDITION_TITLES[code] ?? SEO.condition.title, locale, { name }),
    description: phrase(SEO.condition.description, locale, { name }),
  });
}

export default async function ConditionPage({
  params,
}: {
  params: Promise<{ locale: string; code: string }>;
}) {
  const { locale: raw, code } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;

  if (!isDatabaseConfigured()) notFound();
  const db = await getDb();

  const disease = await findDisease(code);
  if (!disease) notFound();

  const rules = await db.collection<MatchingRule>("matching_rules").find({ diseaseCode: code }).toArray();
  // Who treats it: the specialties the condition belongs to, and those its pathways run through.
  const codes = [...new Set([disease.primarySpecialtyCode, ...(disease.specialtyCodes ?? []), ...rules.map((rule) => rule.specialtyCode)])];
  const [content, specialties, treatments, bands, hospitals, doctors] = await Promise.all([
    getContent(),
    listSpecialties(),
    db
      .collection<Treatment>("treatments")
      .find({ _id: { $in: rules.map((rule) => rule.treatmentCode) } })
      .toArray(),
    priceBandsFor(rules.map((rule) => rule.treatmentCode)),
    hospitalsFor(codes),
    doctorsFor(codes, 12),
  ]);
  // Hospitals' own prices for this disease (Console → Hospitals → Diseases & rates), and its general estimate.
  const rates = await ratesForDiseases([code]);
  const general = resolvePrice(code, disease, rates);
  const fromPrice = (hospitalId: string) => resolvePrice(code, disease, rates, { hospitalId });

  const guide = publishedGuide(code);
  const treatmentById = new Map(treatments.map((item) => [item._id, item]));
  const specialtyName = (value: string) =>
    t(specialties.find((item) => item._id === value)?.name, locale) || value;

  return (
    <>
      <Header content={content} locale={locale} path={`/conditions/${code}`} />
      <JsonLd
        data={[
          conditionJsonLd(locale, disease, treatments.map((item) => t(item.name, locale)), guide?.review ?? null),
          breadcrumbJsonLd(locale, [
            { name: t(CONDITION_COPY.title, locale), path: "/conditions" },
            { name: t(disease.name, locale), path: `/conditions/${code}` },
          ]),
        ]}
      />

      <main className="bg-surface-muted px-4 py-12 sm:py-16">
        <div className="mx-auto w-full max-w-3xl">
          <Link href={`/${locale}/conditions`} className="text-sm font-bold text-brand hover:underline">
            &larr; {t(CONDITION_COPY.back, locale)}
          </Link>

          <div className="card mt-4 p-7 sm:p-9">
            <h1 className="text-3xl font-extrabold tracking-tight text-ink">
              {t(disease.name, locale)}
            </h1>
            <p className="mt-1.5 text-ink-soft">
              {t(CONDITION_COPY.specialty, locale)}: {specialtyName(disease.primarySpecialtyCode)}
              {disease.icd10 ? ` · ICD-10 ${disease.icd10}` : ""}
            </p>

            {disease.description?.en ? <p className="mt-5 leading-relaxed text-ink-soft">{t(disease.description, locale)}</p> : null}

            {disease.stay || general.source === "general" ? (
              <div className="mt-5 flex flex-wrap gap-2">
                {disease.stay?.inpatientNights ? (
                  <span className="chip">
                    <Icon name="bed" className="h-4 w-4" />
                    {t(CONDITION_COPY.typicalStay, locale)}: {disease.stay.inpatientNights.min}–{disease.stay.inpatientNights.max} {t(CONDITION_COPY.nights, locale)}
                  </span>
                ) : null}
                {disease.stay?.daysInCountry ? (
                  <span className="chip">
                    <Icon name="clock" className="h-4 w-4" />
                    {disease.stay.daysInCountry.min}–{disease.stay.daysInCountry.max} {t(CONDITION_COPY.daysInIndia, locale)}
                  </span>
                ) : null}
                {general.source === "general" && general.min !== null ? (
                  <span className="chip" title={t(CONDITION_COPY.generalEstimate, locale)}>
                    <Icon name="card" className="h-4 w-4" />
                    {t(CONDITION_COPY.estimate, locale)}: {priceText(general.currency, general.min, general.max)}
                  </span>
                ) : null}
              </div>
            ) : null}

            <section className="mt-8">
              <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-ink-soft">
                {t(CONDITION_COPY.pathways, locale)}
              </h2>
              <ul className="mt-3 space-y-3">
                {rules.map((rule) => {
                  const treatment = treatmentById.get(rule.treatmentCode);
                  const estimate = estimateFor(rule.treatmentCode, bands);
                  return (
                    <li key={rule._id} className="rounded-xl2 border border-line bg-surface-muted p-4">
                      <p className="font-semibold text-ink">
                        {treatment ? t(treatment.name, locale) : rule.treatmentCode}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <span className="chip">
                          <Icon name="bed" className="h-4 w-4" />
                          {rule.inpatientNights.min}–{rule.inpatientNights.max}{" "}
                          {t(CONDITION_COPY.nights, locale)}
                        </span>
                        <span className="chip">
                          <Icon name="clock" className="h-4 w-4" />
                          {rule.daysInCountry.min}–{rule.daysInCountry.max}{" "}
                          {t(CONDITION_COPY.days, locale)}
                        </span>
                        {estimate.kind !== "none" ? (
                          <span className="chip">
                            <Icon name="card" className="h-4 w-4" />
                            {money(estimate.min)}–{money(estimate.max)}
                          </span>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>

            {hospitals.length ? (
              <section className="mt-8">
                <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-ink-soft">{t(CONDITION_COPY.hospitals, locale)}</h2>
                <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                  {hospitals.map((hospital) => (
                    <li key={hospital._id}>
                      <Link href={`/${locale}/hospitals/${hospital._id}`} className="link-card flex h-full flex-col rounded-xl2 border border-line bg-white p-4">
                        <span className="font-bold text-ink">{hospital.name}</span>
                        <span className="text-sm text-ink-soft">
                          {[hospital.city, ...accreditationLabels(hospital)].filter(Boolean).join(" · ")}
                        </span>
                        {(() => {
                          const price = fromPrice(hospital._id);
                          return price.source === "hospital" && price.min !== null ? (
                            <span className="mt-1 text-sm font-semibold text-ink">
                              {t(CONDITION_COPY.from, locale)} {priceText(price.currency, price.min, price.max)}
                            </span>
                          ) : null;
                        })()}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {doctors.length ? (
              <section className="mt-8">
                <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-ink-soft">{t(CONDITION_COPY.doctors, locale)}</h2>
                <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                  {doctors.map((doctor) => (
                    <li key={doctor._id}>
                      <Link href={`/${locale}/doctors/${doctor._id}`} className="link-card flex h-full flex-col rounded-xl2 border border-line bg-white p-4">
                        <span className="font-bold text-ink">{doctor.name}</span>
                        <span className="text-sm text-ink-soft">
                          {[doctor.designation, doctorSpecialtyCodes(doctor).map(specialtyName).join(", ")].filter(Boolean).join(" · ")}
                        </span>
                        {doctor.experienceYears ? (
                          <span className="text-sm text-ink-muted">
                            {doctor.experienceYears}+ {t(HOSPITAL_COPY.years, locale)}
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {guide ? (
              <div className="mt-9 border-t border-line pt-8">
                <TreatmentGuide guide={guide.guide} review={guide.review} locale={locale} />
              </div>
            ) : null}

            <p className="mt-8 border-t border-line pt-5 text-sm leading-relaxed text-ink-soft">
              {t(CONDITION_COPY.disclaimer, locale)} {t(PLAN_COPY.indicative, locale)}
            </p>
          </div>

          <Link href={`/${locale}#quote-form`} className="btn btn-primary mt-6">
            {t(CONDITION_COPY.cta, locale)}
          </Link>
        </div>
      </main>

      <Footer content={content} locale={locale} />
    </>
  );
}
