import { COMPANY, companyAddress, companyTel } from "@/lib/company";
import { LEGAL_COMMON } from "@/lib/legal-copy";
import { t } from "@/lib/localize";
import type { Locale } from "@/lib/i18n";

/** The company's registered details, the same on the legal, about and contact pages. */
export function CompanyDetails({ locale, className = "", showFounder = false }: { locale: Locale; className?: string; showFounder?: boolean }) {
  const rows: [string, React.ReactNode][] = [
    [t(LEGAL_COMMON.legalName, locale), COMPANY.legalName],
    [t(LEGAL_COMMON.cin, locale), COMPANY.cin],
    [t(LEGAL_COMMON.office, locale), companyAddress()],
    [t(LEGAL_COMMON.phone, locale), <a key="tel" href={companyTel()} className="text-brand underline-offset-2 hover:underline">{COMPANY.phone}</a>],
    [t(LEGAL_COMMON.email, locale), <a key="mail" href={`mailto:${COMPANY.email}`} className="text-brand underline-offset-2 hover:underline">{COMPANY.email}</a>],
    ...(showFounder ? ([[t(LEGAL_COMMON.founder, locale), COMPANY.founder]] as [string, React.ReactNode][]) : []),
  ];
  return (
    <section aria-label={t(LEGAL_COMMON.company, locale)} className={`rounded-[1.25rem] bg-white/80 p-5 ring-1 ring-line ${className}`}>
      <h2 className="text-sm font-bold uppercase tracking-wider text-slate">{t(LEGAL_COMMON.company, locale)}</h2>
      <dl translate="no" className="mt-3 grid gap-x-6 gap-y-2 text-[15px] leading-snug sm:grid-cols-[auto_1fr]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="font-semibold text-slate">{label}</dt>
            <dd className="text-navy">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
