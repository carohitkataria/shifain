/**
 * What search engines are told: one address per page, only the languages the
 * server writes, a title for every priority page, and structured data that
 * matches the page.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { breadcrumbJsonLd, clip, conditionJsonLd, doctorJsonLd, fill, hospitalJsonLd, hospitalTitle, INDEXED_LOCALES, languageAlternates, organizationJsonLd, pageMetadata, phrase, searchTitle } from "../../src/lib/seo.ts";
import { CONDITION_TITLES, SEO, TREATMENT_TITLES } from "../../src/lib/seo-copy.ts";
import { storedText, t } from "../../src/lib/localize.ts";
import { LOCALES } from "../../src/lib/i18n.ts";

delete process.env.BASE_URL;

// Canonical and hreflang.
const page = pageMetadata({ locale: "ru", path: "/hospitals/h-x", title: "Клиника", description: "Описание" });
assert.equal(page.title, "Клиника | Shifain");
assert.equal(page.alternates?.canonical, "https://shifain.com/ru/hospitals/h-x");
assert.equal(page.robots, undefined);
const languages = languageAlternates("/faq");
assert.deepEqual(Object.keys(languages), ["en", "ru", "uz", "uz-Cyrl", "x-default"]);
assert.equal(languages["uz-Cyrl"], "https://shifain.com/oz/faq");
assert.equal(languages["x-default"], "https://shifain.com/en/faq");

// A language translated in the browser is kept out, and claims no canonical.
for (const locale of LOCALES.filter((item) => !INDEXED_LOCALES.includes(item))) {
  const other = pageMetadata({ locale, path: "", title: "x", description: "y" });
  assert.deepEqual(other.robots, { index: false, follow: true }, locale);
  assert.equal(other.alternates, undefined, locale);
}

// Titles fit a search result, and descriptions are cut at a word.
for (const group of [CONDITION_TITLES, TREATMENT_TITLES]) {
  for (const [code, text] of Object.entries(group)) {
    for (const locale of ["en", "ru", "uz", "ar"] as const) assert.ok(text[locale] && text[locale].length <= 65, `${code} ${locale}: ${text[locale].length}`);
  }
}
const diseases = JSON.parse(readFileSync("src/data/catalogue/diseases.json", "utf8")) as { _id: string }[];
for (const code of Object.keys(CONDITION_TITLES)) assert.ok(diseases.some((item) => item._id === code), `no such condition: ${code}`);
// The brand is left out where it would push the words patients search for past the cut.
assert.equal(searchTitle("Terms of use"), "Terms of use | Shifain");
assert.equal(searchTitle("Heart Bypass and Angioplasty in India: Cost, Hospitals"), "Heart Bypass and Angioplasty in India: Cost, Hospitals");
assert.equal(searchTitle("About Shifain"), "About Shifain");
const long = pageMetadata({ locale: "en", path: "", title: "Heart Bypass and Angioplasty in India: Cost, Hospitals", description: "x" });
assert.equal(long.title, "Heart Bypass and Angioplasty in India: Cost, Hospitals");
assert.equal(long.openGraph?.title, "Heart Bypass and Angioplasty in India: Cost, Hospitals | Shifain");
assert.equal(clip("one two three", 9), "one two…");
assert.equal(clip("short"), "short");
assert.equal(fill("{name}: {other}", { name: "A" }), "A: {other}");

assert.equal(phrase(SEO.condition.title, "oz", { name: "Инсульт" }), "Инсульт: Ҳиндистонда даволаш, нархи ва шифохоналар");
assert.equal(phrase(SEO.condition.title, "en", { name: "Stroke" }), "Stroke: Treatment in India, Cost and Hospitals");

// Every template has its placeholders in every language.
for (const text of [SEO.condition.title, SEO.condition.description, SEO.hospital.title, SEO.hospital.description]) {
  for (const locale of ["en", "ru", "uz", "ar"] as const) assert.match(text[locale], /\{name\}/);
}

// Structured data.
assert.equal(hospitalTitle({ name: "Artemis Hospital", city: "Gurgaon" }), "Artemis Hospital, Gurgaon");
assert.equal(hospitalTitle({ name: "Manipal Hospitals Dwarka, Delhi", city: "Delhi" }), "Manipal Hospitals Dwarka, Delhi");
const hospital = hospitalJsonLd("en", { _id: "h-x", name: "X", city: "Delhi" }, { name: "X, Delhi", specialties: ["Cardiology"] });
assert.equal(hospital["@type"], "Hospital");
assert.equal("aggregateRating" in hospital, false, "Google's rating is never our markup");
const condition = conditionJsonLd("ru", { _id: "c", name: { en: "Stroke", ru: "Инсульт", uz: "Insult" }, icd10: "I63" }, ["Терапия"]) as { about: { name: string; code: { code: string } } };
assert.equal(condition.about.name, "Инсульт");
assert.equal(condition.about.code.code, "I63");
const doctor = doctorJsonLd("en", { _id: "d", name: "Dr. A" }, { specialties: [], hospitals: [] }) as { mainEntity: { name: string } };
assert.equal(doctor.mainEntity.name, "Dr. A");
const crumbs = breadcrumbJsonLd("en", [{ name: "FAQ", path: "/faq" }]) as { itemListElement: { position: number; item: string }[] };
assert.deepEqual(crumbs.itemListElement.map((item) => [item.position, item.item]), [[1, "https://shifain.com/en"], [2, "https://shifain.com/en/faq"]]);
{
  // The company behind the brand, as Meta and search engines read it.
  const org = (organizationJsonLd()["@graph"] as Record<string, unknown>[])[0];
  assert.equal(org.name, "Shifain");
  assert.equal(org.legalName, "PIEPHI TECHNOLOGIES (OPC) PRIVATE LIMITED");
  assert.equal(org.telephone, "+91 75030 70727");
  assert.equal(org.email, "care@shifain.com");
  assert.deepEqual(org.address, { "@type": "PostalAddress", streetAddress: "17/1 Fazalwas, Near IndusInd Bank, Pachgaon", addressLocality: "Gurgaon", addressRegion: "Haryana", postalCode: "122413", addressCountry: "IN" });
  assert.deepEqual(org.sameAs, ["https://www.linkedin.com/company/shifain/", "https://www.instagram.com/shifain_dot_com/"]);
  assert.match(String(org.logo), /^https:\/\/.+\/brand\/icon-512\.png$/);
}

// Arabic is written by the server from stored translations; without one, the English stays.
storedText.set("ar", new Map([["Cardiac care", "رعاية القلب"]]));
assert.equal(t({ en: "Cardiac  care", ru: "", uz: "" }, "ar"), "رعاية القلب");
assert.equal(t({ en: "Oncology", ru: "", uz: "" }, "ar"), "Oncology");
assert.equal(t({ en: "Cardiac care", ru: "", uz: "" }, "fr"), "Cardiac care");
storedText.clear();

console.log("seo: ok");
