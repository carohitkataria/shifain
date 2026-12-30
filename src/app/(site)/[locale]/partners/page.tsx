import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Partners } from "@/components/sections/Engage";
import { getContent } from "@/lib/store";
import { pageMetadata } from "@/lib/seo";
import { t } from "@/lib/localize";
import type { L } from "@/lib/content-types";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";

const TITLE: L = { en: "Work with Shifain", ru: "Работайте с Shifain", uz: "Shifain bilan ishlang" };
const LEAD: L = {
  en: "For doctors who refer patients to India, and for hospitals that treat them.",
  ru: "Для врачей, которые направляют пациентов в Индию, и клиник, которые их лечат.",
  uz: "Bemorlarni Hindistonga yo'llaydigan shifokorlar va ularni davolaydigan shifoxonalar uchun.",
};

type Props = { params: Promise<{ locale: string }> };
const localeOf = async ({ params }: Props): Promise<Locale> => {
  const { locale } = await params;
  return isLocale(locale) ? locale : DEFAULT_LOCALE;
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const locale = await localeOf(props);
  return pageMetadata({ locale, path: "/partners", title: `${t(TITLE, locale)} | Shifain`, description: t(LEAD, locale) });
}

/** For doctors and hospitals, away from the patients' homepage. */
export default async function PartnersPage(props: Props) {
  const locale = await localeOf(props);
  const content = await getContent();
  return (
    <>
      <Header content={content} locale={locale} path="/partners" />
      <main className="bg-white">
        <div className="ui-container pt-12 lg:pt-16">
          <h1 className="ui-h2">{t(TITLE, locale)}</h1>
          <p className="ui-lead">{t(LEAD, locale)}</p>
        </div>
        <Partners content={content} locale={locale} />
      </main>
      <Footer content={content} locale={locale} />
    </>
  );
}
