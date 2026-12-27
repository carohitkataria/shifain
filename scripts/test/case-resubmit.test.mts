/**
 * The same submission twice opens one case: a double tap or a retry gets the
 * first case back (marked duplicate, so nobody is told twice); a different
 * request, another person, or the same words much later open their own.
 */
import assert from "node:assert/strict";
const { resetFakeDb, fakeCollection } = await import("./fakes/db.mts");
const { createCase, submissionKey, RESUBMIT_WINDOW_MS } = await import("../../src/lib/cases.ts");

const base = {
  locale: "en",
  patient: { name: "Asha Karimova", phone: "+998 90 123 45 67", country: "Uzbekistan", email: null },
  statedNeed: "Cardiology",
  intakeRoute: "description" as const,
  description: "Chest pain when climbing stairs.",
  answers: null,
  reports: [],
  source: "website" as const,
  referredBy: null,
};

resetFakeDb({});
const first = await createCase(base);
assert.equal(first.duplicate, undefined);
const again = await createCase({ ...base, description: "  chest pain when   climbing stairs. " });
assert.equal(again.duplicate, true, "the same words (spacing and case aside) are a repeat");
assert.equal(again._id, first._id);
assert.equal(fakeCollection("cases").length, 1);

// Another need, another person: a case each.
const other = await createCase({ ...base, statedNeed: "Orthopaedics", description: "Knee pain." });
const someoneElse = await createCase({ ...base, patient: { ...base.patient, phone: "+998 91 000 00 00" } });
assert.equal(other.duplicate, undefined);
assert.equal(someoneElse.duplicate, undefined);
assert.equal(fakeCollection("cases").length, 3);

// The same words after the window: a new request.
const guard = fakeCollection("case_submits").find((row) => row.reference === first._id)!;
guard.at = new Date(Date.now() - RESUBMIT_WINDOW_MS - 1000);
const later = await createCase(base);
assert.equal(later.duplicate, undefined);
assert.notEqual(later._id, first._id);

// The first case was deleted: sending again opens a fresh one.
resetFakeDb({});
const gone = await createCase(base);
fakeCollection("cases").splice(0);
const fresh = await createCase(base);
assert.equal(fresh.duplicate, undefined);
assert.notEqual(fresh._id, gone._id);

// The key holds no patient detail and tells a draft from a case.
const key = submissionKey(base);
assert.match(key, /^[a-f0-9]{32}$/);
assert.notEqual(key, submissionKey({ ...base, status: "draft" }));

console.log("case resubmit: repeats get the first case; other requests, later, or after a delete open new ones pass");
