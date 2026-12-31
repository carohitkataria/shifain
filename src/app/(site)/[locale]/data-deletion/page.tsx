import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { DATA_DELETION } from "@/lib/legal-copy";
import { t } from "@/lib/localize";
import { getContent } from "@/lib/store";
import { pageMetadata } from "@/lib/seo";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";

export const revalidate = 600;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  await getContent();
  return pageMetadata({ locale, path: "/data-deletion", title: t(DATA_DELETION.title, locale), description: t(DATA_DELETION.lead, locale) });
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  return <LegalPage doc={DATA_DELETION} locale={locale} path="/data-deletion" />;
}
