import type { Metadata } from "next";
import { t } from "@/lib/localize";
import { pageMetadata } from "@/lib/seo";
import { SEO } from "@/lib/seo-copy";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Hero } from "@/components/sections/Hero";
import { Guarantee, Journey, Services, Usps, WhyIndia } from "@/components/sections/Feature";
import { Comparison, Costs, Doctors, Hospitals, Specialties, Stats } from "@/components/sections/Catalog";
import { Faq, Planner, Stories } from "@/components/sections/Engage";
import { Closing, Tracker, Upload } from "@/components/sections/Band";
import { SECTION_IDS, type SectionId, type SiteContent } from "@/lib/content-types";
import { getContent } from "@/lib/store";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";

type SectionProps = { content: SiteContent; locale: Locale };

/** Every homepage section, keyed so the admin panel can order and hide them. */
const SECTIONS: Record<Exclude<SectionId, "partners">, (props: SectionProps) => React.ReactNode | Promise<React.ReactNode>> = {
  hero: Hero,
  stats: Stats,
  usps: Usps,
  journey: Journey,
  specialties: Specialties,
  aiPlanner: Planner,
  upload: Upload,
  tracker: Tracker,
  guarantee: Guarantee,
  costs: Costs,
  hospitals: Hospitals,
  doctors: Doctors,
  comparison: Comparison,
  services: Services,
  whyIndia: WhyIndia,
  stories: Stories,
  faq: Faq,
  closing: Closing,
};

/**
 * On a phone the page keeps to what a patient needs to begin: start, how it
 * works, hospitals, cost, questions. The rest is one tap away in the menu.
 */
const WIDE_ONLY = new Set<SectionId>(["specialties", "whyIndia", "usps", "services", "comparison", "closing"]);

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  await getContent();
  return pageMetadata({ locale, path: "", title: t(SEO.home.title, locale), description: t(SEO.home.description, locale) });
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const content = await getContent();

  // Doctors and hospitals who want to work with us have their own page (/partners).
  const visible = SECTION_IDS.filter((id): id is Exclude<SectionId, "partners"> => id !== "partners" && content.sections[id]?.enabled !== false).sort(
    (a, b) => (content.sections[a]?.order ?? 0) - (content.sections[b]?.order ?? 0),
  );

  return (
    <>
      <Header content={content} locale={locale} />
      <main>
        {visible.map((id) => {
          const SectionComponent = SECTIONS[id];
          const section = <SectionComponent key={id} content={content} locale={locale} />;
          // With the hero off, the closing section holds the form and must stay.
          return WIDE_ONLY.has(id) && (id !== "closing" || content.sections.hero?.enabled !== false) ? (
            <div key={id} className="hidden md:block">
              {section}
            </div>
          ) : (
            section
          );
        })}
      </main>
      <Footer content={content} locale={locale} />
    </>
  );
}
