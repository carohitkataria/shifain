import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { CaseIntake } from "@/components/CaseIntake";
import { INTAKE } from "@/lib/intake-flow-copy";
import { getContent } from "@/lib/store";
import { t } from "@/lib/localize";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";

type Props = { params: Promise<{ locale: string }> };
const localeOf = async ({ params }: Props): Promise<Locale> => {
  const { locale } = await params;
  return isLocale(locale) ? locale : DEFAULT_LOCALE;
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: t(INTAKE.pageTitle, await localeOf(props)), robots: { index: false, follow: true } };
}

/** The patient's own page for opening a case: reports in, details checked, number confirmed. */
export default async function CasePage(props: Props) {
  const locale = await localeOf(props);
  const content = await getContent();
  return (
    <>
      <Header content={content} locale={locale} />
      <main className="min-h-[70vh] bg-surface-muted">
        <h1 className="sr-only">{t(INTAKE.pageTitle, locale)}</h1>
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
          <CaseIntake locale={locale} ownPage />
        </div>
      </main>
      <Footer content={content} locale={locale} />
    </>
  );
}
