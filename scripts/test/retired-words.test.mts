/** Old homepage wording kept in the database gives way to today's; the owner's own words stay. No database. */
import assert from "node:assert/strict";
import { defaultContent } from "../../src/lib/default-content.ts";
import { RETIRED, withoutRetired } from "../../src/lib/retired-words.ts";

const at = (root: unknown, path: string) =>
  path.split(".").reduce<unknown>((value, key) => (Array.isArray(value) ? value.find((item) => item.id === key) : (value as Record<string, unknown> | undefined)?.[key]), root);

for (const [path, old] of Object.entries(RETIRED)) {
  const shipped = at(defaultContent, path);
  assert.equal(typeof shipped, "string", `${path} still exists`);
  assert.notEqual(shipped, old, `${path} was really changed`);
}

const stored = structuredClone(defaultContent);
stored.closing.body = { en: RETIRED["closing.body.en"], ru: RETIRED["closing.body.ru"], uz: "O'zimning matnim" };
stored.faq.items = [{ ...stored.faq.items.find((item) => item.id === "f6")!, answer: { en: RETIRED["faq.items.f6.answer.en"], ru: "Свой ответ", uz: "x" } }, { id: "mine", question: { en: "Q", ru: "Q", uz: "Q" }, answer: { en: RETIRED["closing.body.en"], ru: "", uz: "" } }];
const shown = withoutRetired(stored, defaultContent);
assert.equal(shown.closing.body.en, defaultContent.closing.body.en);
assert.equal(shown.closing.body.uz, "O'zimning matnim", "the owner's own words stay");
assert.equal(shown.faq.items[0].answer.en, defaultContent.faq.items.find((item) => item.id === "f6")!.answer.en, "found by id, wherever the item stands");
assert.equal(shown.faq.items[0].answer.ru, "Свой ответ");
assert.deepEqual(shown.faq.items[1], stored.faq.items[1], "an item the owner added is left alone");
assert.deepEqual(withoutRetired({}, defaultContent), {});
console.log("retired words: ok");
