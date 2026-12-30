import type { Metadata } from "next";
import { LOCALES, LOCALE_META, type Locale } from "./i18n";
import type { L } from "./content-types";
import { t } from "./localize";
import { SEO } from "./seo-copy";
import { toUzCyrillic } from "./uz-cyrillic";

/**
 * What search engines are told about each public page: its own title and
 * description, its one address (canonical), its other languages (hreflang)
 * and structured data. Pure, tested in scripts/test/seo.test.mts.
 */

/**
 * The languages offered to search engines: the ones whose text is in the page
 * the server sends. The others start as the English page and are translated in
 * the browser, so a crawler would file nine copies of the English site.
 * To add Arabic once its stored translations are complete, add "ar" here: the
 * sitemap, hreflang and robots tags all follow.
 */
export const INDEXED_LOCALES: readonly Locale[] = ["en", "ru", "uz", "oz"];
export const isIndexed = (locale: Locale) => INDEXED_LOCALES.includes(locale);

export const siteUrl = () => (process.env.BASE_URL?.trim() || "https://shifain.com").replace(/\/$/, "");

/** Every indexed language of a page, and English for everyone else. */
export function languageAlternates(path: string): Record<string, string> {
  const root = siteUrl();
  return {
    ...Object.fromEntries(LOCALES.filter(isIndexed).map((locale) => [LOCALE_META[locale].htmlLang, `${root}/${locale}${path}`])),
    "x-default": `${root}/en${path}`,
  };
}

/** Puts {name}-style values into a template. */
export const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);

/** A template in the page's language with its values in place. Cyrillic Uzbek converts the words around the placeholders, never the placeholders. */
export function phrase(text: L, locale: Locale, values: Record<string, string>): string {
  if (locale !== "oz") return fill(t(text, locale), values);
  return (text.uz || text.en)
    .split(/(\{\w+\})/)
    .map((part) => (/^\{\w+\}$/.test(part) ? fill(part, values) : toUzCyrillic(part)))
    .join("");
}

/** Shortened at a word, for descriptions search results would cut anyway. */
export function clip(text: string, max = 165): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max / 2)).replace(/[\s,;:.–—-]+$/, "")}…`;
}

const BRAND = "Shifain";
const OG_IMAGE = { url: "/brand/og-image.png", width: 1200, height: 630, alt: BRAND };

/** Search results cut a title at about this many characters. */
const TITLE_MAX = 60;

/** The brand goes last, and only where it fits: search engines show the site's name beside the result anyway. */
export const searchTitle = (title: string) => {
  const branded = `${title} | ${BRAND}`;
  return title.includes(BRAND) || branded.length > TITLE_MAX ? title : branded;
};

/** The metadata of one public page. `path` is the address without its language: "" or "/hospitals/x". */
export function pageMetadata({ locale, path, title, description, image }: { locale: Locale; path: string; title: string; description: string; image?: string | null }): Metadata {
  const url = `${siteUrl()}/${locale}${path}`;
  // Link previews (WhatsApp, Telegram) are not cut at 60 and always carry the brand.
  const social = title.includes(BRAND) ? title : `${title} | ${BRAND}`;
  const summary = clip(description);
  const images = [image ? { url: image, alt: title } : OG_IMAGE];
  return {
    title: searchTitle(title),
    description: summary,
    ...(isIndexed(locale) ? { alternates: { canonical: url, languages: languageAlternates(path) } } : { robots: { index: false, follow: true } }),
    openGraph: { type: "website", siteName: BRAND, title: social, description: summary, url, locale: LOCALE_META[locale].htmlLang, images },
    twitter: { card: "summary_large_image", title: social, description: summary, images: images.map((item) => item.url) },
  };
}

// ---------------------------------------------------------------- structured data

type Json = Record<string, unknown>;

/** The company behind the site, as registered. */
export const COMPANY = {
  legalName: "Piephi Technologies (OPC) Private Limited",
  city: "Gurugram",
  region: "Haryana",
  postalCode: "122413",
  founder: "CA Rohit Kataria",
} as const;

const organizationId = () => `${siteUrl()}/#organization`;

export function organizationJsonLd(contact: { phone?: string; email?: string; whatsapp?: string }): Json {
  const root = siteUrl();
  const telephone = contact.phone || contact.whatsapp || null;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": organizationId(),
        name: BRAND,
        legalName: COMPANY.legalName,
        url: root,
        logo: `${root}/brand/icon-512.png`,
        description: "Medical travel facilitator for patients from abroad who are treated in India. Not a hospital.",
        address: { "@type": "PostalAddress", addressLocality: COMPANY.city, addressRegion: COMPANY.region, postalCode: COMPANY.postalCode, addressCountry: "IN" },
        founder: { "@type": "Person", name: COMPANY.founder },
        ...(telephone || contact.email
          ? { contactPoint: { "@type": "ContactPoint", contactType: "customer service", ...(telephone ? { telephone } : {}), ...(contact.email ? { email: contact.email } : {}) } }
          : {}),
      },
      { "@type": "WebSite", "@id": `${root}/#website`, url: root, name: BRAND, publisher: { "@id": organizationId() } },
    ],
  };
}

/** Home › list › page. Names as the visitor sees them. */
export function breadcrumbJsonLd(locale: Locale, trail: { name: string; path: string }[]): Json {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [{ name: BRAND, path: "" }, ...trail].map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${siteUrl()}/${locale}${item.path}`,
    })),
  };
}

type HospitalFacts = {
  _id: string;
  name: string;
  city: string;
  state?: string | null;
  address?: string | null;
  pincode?: string | null;
  lat?: number | null;
  lng?: number | null;
  officialWebsite?: string | null;
  yearEstablished?: number | null;
};

/** No rating here on purpose: Google does not accept ratings copied from its own Maps as a site's markup. */
export function hospitalJsonLd(locale: Locale, hospital: HospitalFacts, more: { name: string; about?: string | null; image?: string | null; specialties: string[] }): Json {
  const url = `${siteUrl()}/${locale}/hospitals/${hospital._id}`;
  return {
    "@context": "https://schema.org",
    "@type": "Hospital",
    "@id": url,
    url,
    name: more.name,
    ...(more.about ? { description: clip(more.about, 300) } : {}),
    ...(more.image ? { image: `${siteUrl()}${more.image}` } : {}),
    address: {
      "@type": "PostalAddress",
      ...(hospital.address ? { streetAddress: hospital.address } : {}),
      addressLocality: hospital.city,
      ...(hospital.state ? { addressRegion: hospital.state } : {}),
      ...(hospital.pincode ? { postalCode: hospital.pincode } : {}),
      addressCountry: "IN",
    },
    ...(hospital.lat != null && hospital.lng != null ? { geo: { "@type": "GeoCoordinates", latitude: hospital.lat, longitude: hospital.lng } } : {}),
    ...(hospital.officialWebsite ? { sameAs: [hospital.officialWebsite] } : {}),
    ...(hospital.yearEstablished ? { foundingDate: String(hospital.yearEstablished) } : {}),
    ...(more.specialties.length ? { knowsAbout: more.specialties } : {}),
  };
}

export function doctorJsonLd(
  locale: Locale,
  doctor: { _id: string; name: string; designation?: string | null; languages?: string[]; officialProfileUrl?: string | null },
  more: { specialties: string[]; image?: string | null; hospitals: { _id: string; name: string }[] },
): Json {
  const root = siteUrl();
  const url = `${root}/${locale}/doctors/${doctor._id}`;
  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url,
    mainEntity: {
      "@type": "Person",
      "@id": url,
      name: doctor.name,
      ...(doctor.designation ? { jobTitle: doctor.designation } : {}),
      ...(more.specialties.length ? { knowsAbout: more.specialties } : {}),
      ...(more.image ? { image: `${root}${more.image}` } : {}),
      ...(doctor.languages?.length ? { knowsLanguage: doctor.languages } : {}),
      ...(doctor.officialProfileUrl ? { sameAs: [doctor.officialProfileUrl] } : {}),
      ...(more.hospitals.length ? { worksFor: more.hospitals.map((item) => ({ "@type": "Hospital", name: item.name, url: `${root}/${locale}/hospitals/${item._id}` })) } : {}),
    },
  };
}

export function conditionJsonLd(locale: Locale, disease: { _id: string; name: L; icd10: string | null }, treatments: string[], review: { name: string; credentials: L; date: string } | null = null): Json {
  const url = `${siteUrl()}/${locale}/conditions/${disease._id}`;
  const name = t(disease.name, locale);
  return {
    "@context": "https://schema.org",
    "@type": "MedicalWebPage",
    "@id": url,
    url,
    name,
    inLanguage: LOCALE_META[locale].htmlLang,
    publisher: { "@id": organizationId() },
    // Only a doctor who really read the page: the guide's reviewer.
    ...(review ? { lastReviewed: review.date, reviewedBy: { "@type": "Person", name: review.name, jobTitle: t(review.credentials, locale) } } : {}),
    about: {
      "@type": "MedicalCondition",
      name,
      ...(disease.icd10 ? { code: { "@type": "MedicalCode", code: disease.icd10, codingSystem: "ICD-10" } } : {}),
      ...(treatments.length ? { possibleTreatment: treatments.map((item) => ({ "@type": "MedicalTherapy", name: item })) } : {}),
    },
  };
}

/** "Artemis Hospital, Gurgaon": the city is part of how patients name a hospital. */
export const hospitalTitle = (hospital: { name: string; city: string }) =>
  hospital.name.toLowerCase().includes(hospital.city.toLowerCase()) ? hospital.name : `${hospital.name}, ${hospital.city}`;

export const operatorLine = (locale: Locale) =>
  `${t(SEO.operator, locale)} ${COMPANY.legalName}, ${COMPANY.city}, ${COMPANY.region} ${COMPANY.postalCode}, India. ${t(SEO.founder, locale)}: ${COMPANY.founder}.`;
