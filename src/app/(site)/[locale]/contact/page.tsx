import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { CompanyDetails } from "@/components/CompanyDetails";
import { COMPANY, brandOwnershipLine, companyTel } from "@/lib/company";
import { CONTACT } from "@/lib/company-copy";
import { getContent } from "@/lib/store";
import { t } from "@/lib/localize";
import { pageMetadata } from "@/lib/seo";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";

export const revalidate = 600;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  await getContent();
  return pageMetadata({ locale, path: "/contact", title: t(CONTACT.title, locale), description: t(CONTACT.lead, locale) });
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const content = await getContent();
  const link = "text-[17px] font-semibold text-brand underline underline-offset-2";
  return (
    <>
      <Header content={content} locale={locale} path="/contact" />
      <main className="bg-white">
        <section className="ui-section bg-hero">
          <div className="ui-container max-w-3xl">
            <h1 className="ui-h2">{t(CONTACT.title, locale)}</h1>
            <p className="ui-lead mt-4">{t(CONTACT.lead, locale)}</p>
            <CompanyDetails locale={locale} showFounder className="mt-6" />
          </div>
        </section>
        <div className="ui-container flex max-w-3xl flex-col gap-10 py-12 sm:py-16">
          <section className="flex flex-col gap-3">
            <h2 className="text-xl font-extrabold text-navy sm:text-2xl">{t(CONTACT.reachTitle, locale)}</h2>
            <p className="text-[17px] leading-relaxed text-[#2c3a5e]">
              {t(CONTACT.emailUs, locale)}: <a href={`mailto:${COMPANY.email}`} className={link}>{COMPANY.email}</a>
            </p>
            <p className="text-[17px] leading-relaxed text-[#2c3a5e]">
              {t(CONTACT.callUs, locale)}: <a href={companyTel()} className={link}>{COMPANY.phone}</a>
            </p>
            <p className="text-[17px] leading-relaxed text-[#2c3a5e]">{t(CONTACT.chat, locale)}</p>
          </section>
          <section className="flex flex-col gap-3">
            <h2 className="text-xl font-extrabold text-navy sm:text-2xl">{t(CONTACT.privacyTitle, locale)}</h2>
            <p className="text-[17px] leading-relaxed text-[#2c3a5e]">{t(CONTACT.privacy, locale)}</p>
            <p className="flex flex-wrap gap-x-5 gap-y-2">
              <Link href={`/${locale}/data-deletion`} className={link}>{t(CONTACT.deletionLink, locale)}</Link>
              <Link href={`/${locale}/privacy`} className={link}>{t(CONTACT.privacyLink, locale)}</Link>
              <Link href={`/${locale}/terms`} className={link}>{t(CONTACT.termsLink, locale)}</Link>
            </p>
          </section>
          <p translate="no" lang="en" className="rounded-[1.25rem] bg-hero p-6 text-[15px] leading-relaxed text-navy">{brandOwnershipLine()}</p>
        </div>
      </main>
      <Footer content={content} locale={locale} />
    </>
  );
}
