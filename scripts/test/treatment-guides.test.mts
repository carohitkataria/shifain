/**
 * Treatment guides: complete in every language, tied to a real condition, with
 * sources, and never on the site without a named reviewer.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GUIDE_COPY, GUIDE_REVIEWS, GUIDES, publishedGuide } from "../../src/lib/treatment-guides.ts";
import { conditionJsonLd } from "../../src/lib/seo.ts";
import type { L } from "../../src/lib/content-types.ts";

const diseases = JSON.parse(readFileSync("src/data/catalogue/diseases.json", "utf8")) as { _id: string }[];
const codes = GUIDES.map((guide) => guide.code);
assert.equal(new Set(codes).size, codes.length);

const numbers = (text: string) => [...new Set(text.replace(/(\d),(\d)/g, "$1.$2").match(/\d+(\.\d+)?/g) ?? [])].sort().join(" ");
const check = (text: L, where: string) => {
  for (const locale of ["en", "ru", "uz"] as const) assert.ok(text[locale]?.trim(), `${where}: no ${locale}`);
  assert.match(text.ru, /[а-яё]/i, `${where}: ru is not Russian`);
  assert.doesNotMatch(text.uz, /[а-яё]/i, `${where}: uz has Cyrillic`);
  // A dose, a wait or a risk must be the same figure in every language.
  assert.equal(numbers(text.ru), numbers(text.en), `${where}: ru figures differ`);
  assert.equal(numbers(text.uz), numbers(text.en), `${where}: uz figures differ`);
};

for (const text of Object.values(GUIDE_COPY)) check(text, "copy");
for (const guide of GUIDES) {
  assert.ok(diseases.some((item) => item._id === guide.code), `no such condition: ${guide.code}`);
  const texts = [guide.lead, guide.flying, guide.send, ...guide.who, ...guide.steps, ...guide.recovery, ...guide.risks, ...guide.faqs.flatMap((faq) => [faq.q, faq.a])];
  texts.forEach((text) => check(text, `${guide.code}: ${text.en.slice(0, 40)}`));
  assert.ok(guide.sources.length >= 2 && guide.sources.every((source) => source.url.startsWith("https://")), guide.code);
}

// The gate.
for (const code of codes) assert.equal(Boolean(publishedGuide(code)), Boolean(GUIDE_REVIEWS[code]), code);
for (const [code, review] of Object.entries(GUIDE_REVIEWS)) {
  assert.ok(codes.includes(code), code);
  assert.ok(review.name.trim() && review.credentials.en.trim() && /^\d{4}-\d{2}-\d{2}$/.test(review.date), code);
}
const disease = { _id: "c", name: { en: "C", ru: "C", uz: "C" }, icd10: null };
assert.equal("reviewedBy" in conditionJsonLd("en", disease, []), false);
const reviewed = conditionJsonLd("en", disease, [], { name: "Dr. A", credentials: { en: "Surgeon", ru: "Хирург", uz: "Jarroh" }, date: "2027-01-05" });
assert.equal(reviewed.lastReviewed, "2027-01-05");

console.log(`treatment guides: ${GUIDES.length} complete, ${Object.keys(GUIDE_REVIEWS).length} reviewed`);
