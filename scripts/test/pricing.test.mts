/**
 * Disease settings and hospital rates: which price a patient sees, and when a
 * mapping row may be saved. No database.
 *
 *   node --experimental-strip-types scripts/test/pricing.test.mts
 */
import assert from "node:assert/strict";
import { lowestRate, rateProblems, readRange, resolvePrice, type HospitalRate } from "../../src/lib/pricing-rules.ts";

const rate = (over: Partial<HospitalRate>): HospitalRate => ({
  _id: over._id ?? "r1",
  hospitalId: "h1",
  diseaseCode: "CAD",
  doctorId: null,
  currency: "USD",
  priceMin: 4000,
  priceMax: 5000,
  stayDays: 5,
  inclusions: null,
  active: true,
  updatedAt: "2026-12-15",
  ...over,
});
const disease = { generalCost: { currency: "USD", min: 4500, max: 7000 } };
const rates = [
  rate({ _id: "hospital" }),
  rate({ _id: "doctor", doctorId: "d1", priceMin: 6000, priceMax: 6500 }),
  rate({ _id: "other-hospital", hospitalId: "h2", priceMin: 3500, priceMax: 4200 }),
  rate({ _id: "inactive", hospitalId: "h3", priceMin: 100, priceMax: 200, active: false }),
  rate({ _id: "other-disease", diseaseCode: "KNEE", priceMin: 50, priceMax: 60 }),
];

// Most specific first: doctor at hospital, hospital, general.
assert.equal(resolvePrice("CAD", disease, rates, { hospitalId: "h1", doctorId: "d1" }).source, "doctor");
assert.equal(resolvePrice("CAD", disease, rates, { hospitalId: "h1", doctorId: "d1" }).min, 6000);
assert.equal(resolvePrice("CAD", disease, rates, { hospitalId: "h1", doctorId: "d9" }).source, "hospital", "a doctor with no own rate: the hospital's");
assert.equal(resolvePrice("CAD", disease, rates, { hospitalId: "h1" }).rateId, "hospital");
assert.equal(resolvePrice("CAD", disease, rates, { hospitalId: "h3" }).source, "general", "an inactive row is not a price");
assert.equal(resolvePrice("CAD", disease, rates, {}).source, "general", "no hospital chosen: the general estimate");
assert.deepEqual(
  [resolvePrice("CAD", disease, rates).min, resolvePrice("CAD", disease, rates).max],
  [4500, 7000],
);
assert.equal(resolvePrice("CAD", null, rates, { hospitalId: "h9" }).source, "none", "nothing configured");
assert.equal(resolvePrice("CAD", { generalCost: { currency: "USD", min: 0, max: 0 } }, []).source, "none", "a zero estimate is no estimate");
assert.deepEqual(
  [resolvePrice("CAD", null, [rate({ priceMin: null, priceMax: 3000 })], { hospitalId: "h1" }).min, resolvePrice("CAD", null, [rate({ priceMin: null, priceMax: 3000 })], { hospitalId: "h1" }).max],
  [3000, 3000],
  "one end given: used for both",
);

// "From" price across hospitals.
assert.equal(lowestRate("CAD", rates)?._id, "other-hospital");
assert.equal(lowestRate("LIVER", rates), null);

// Saving a mapping row.
const cardiac = { primarySpecialtyCode: "cardiology", specialtyCodes: ["cardiac-surgery"] };
const ok = { disease: cardiac, hospitalSpecialties: ["cardiology", "gynaecology"], doctor: null, priceMin: 4000, priceMax: 5000, duplicate: false };
assert.deepEqual(rateProblems(ok), []);
assert.deepEqual(rateProblems({ ...ok, doctor: { specialties: ["cardiology"], atHospital: true } }), []);
assert.equal(rateProblems({ ...ok, disease: null }).length, 1);
assert.match(rateProblems({ ...ok, hospitalSpecialties: ["gynaecology"] })[0], /none of the disease's specialties/);
assert.match(rateProblems({ ...ok, doctor: { specialties: ["cardiology"], atHospital: false } })[0], /not linked/);
assert.match(rateProblems({ ...ok, doctor: { specialties: ["gynaecology"], atHospital: true } })[0], /does not treat/);
assert.match(rateProblems({ ...ok, priceMin: 6000, priceMax: 5000 })[0], /lowest price is above/);
assert.match(rateProblems({ ...ok, duplicate: true })[0], /already a row/);
assert.deepEqual(rateProblems({ ...ok, priceMin: null, priceMax: null }), [], "a mapping without a price is allowed");

// Ranges.
assert.deepEqual(readRange(3, 5), { min: 3, max: 5 });
assert.deepEqual(readRange(null, 5), { min: 5, max: 5 });
assert.equal(readRange(null, null), null);
assert.equal(readRange(6, 5), null);

console.log("pricing: doctor, hospital and general prices, from-prices, mapping checks and ranges pass");
