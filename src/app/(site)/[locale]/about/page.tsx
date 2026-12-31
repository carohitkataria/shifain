import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { CompanyDetails } from "@/components/CompanyDetails";
import { brandOwnershipLine } from "@/lib/company";
import { ABOUT } from "@/lib/company-copy";
import { getContent } from "@/lib/store";
import { t } from "@/lib/localize";
import { pageMetadata } from "@/lib/seo";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";

export const revalidate = 600;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  await getContent();
  return pageMetadata({ locale, path: "/about", title: t(ABOUT.title, locale), description: t(ABOUT.lead, locale) });
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const content = await getContent();
  return (
    <>
      <Header content={content} locale={locale} path="/about" />
      <main className="bg-white">
        <section className="ui-section bg-hero">
          <div className="ui-container max-w-3xl">
            <h1 className="ui-h2">{t(ABOUT.title, locale)}</h1>
            <p className="ui-lead mt-4">{t(ABOUT.lead, locale)}</p>
          </div>
        </section>
        <div className="ui-container flex max-w-3xl flex-col gap-10 py-12 sm:py-16">
          <section className="flex flex-col gap-3">
            <h2 className="text-xl font-extrabold text-navy sm:text-2xl">{t(ABOUT.whatTitle, locale)}</h2>
            {ABOUT.what.map((paragraph) => (
              <p key={paragraph.en} className="text-[17px] leading-relaxed text-[#2c3a5e]">{t(paragraph, locale)}</p>
            ))}
          </section>
          <section className="flex flex-col gap-3">
            <h2 className="text-xl font-extrabold text-navy sm:text-2xl">{t(ABOUT.companyTitle, locale)}</h2>
            <p translate="no" lang="en" className="text-[17px] leading-relaxed text-[#2c3a5e]">{brandOwnershipLine()}</p>
            <CompanyDetails locale={locale} showFounder />
            <Link href={`/${locale}/contact`} className="self-start text-[17px] font-semibold text-brand underline underline-offset-2">
              {t(ABOUT.contactLink, locale)}
            </Link>
          </section>
        </div>
      </main>
      <Footer content={content} locale={locale} />
    </>
  );
}
