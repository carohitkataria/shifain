/**
 * The medical visa checklist: whose turn it is, who is told when it moves,
 * and the checks on the passport details. No database.
 *
 *   node --experimental-strip-types scripts/test/visa.test.mts
 */
import assert from "node:assert/strict";
import { detailProblems, emptyVisa, fitPackagesToCountry, handoffs, ownVisaProblems, progress, routesFor, stepsFor, visaNeeded, visaPath, visaRequirement, visaSupportChosen, whoseTurn, type StepState, type VisaFile, type VisaStep } from "../../src/lib/visa-rules.ts";

const done: StepState = { status: "done", fileId: "f", note: null, at: "2026-12-15", by: "x" };
const withSteps = (steps: VisaStep[], base: VisaFile = emptyVisa(true)): VisaFile => ({ ...base, steps: { ...base.steps, ...Object.fromEntries(steps.map((step) => [step, done])) } });
const patientSteps: VisaStep[] = ["details", "passport", "photo", "reports"];

// Steps: attendants only when someone travels with the patient.
assert.equal(stepsFor(emptyVisa(true)).includes("attendants"), false);
assert.equal(stepsFor(emptyVisa(true, 1)).includes("attendants"), true);

// Whose turn.
assert.deepEqual(whoseTurn(emptyVisa(true)), { owner: "patient", step: "details" });
assert.deepEqual(whoseTurn(withSteps(["details", "photo"])), { owner: "patient", step: "passport" }, "patient steps in any order");
assert.deepEqual(whoseTurn(withSteps(patientSteps)), { owner: "hospital", step: "letter" }, "all patient documents in: the hospital's turn");
assert.deepEqual(whoseTurn(withSteps(patientSteps, emptyVisa(true, 2))), { owner: "patient", step: "attendants" }, "attendants' passports before the hospital");
assert.deepEqual(whoseTurn(withSteps([...patientSteps, "letter"])), { owner: "coordinator", step: "review" });
assert.deepEqual(whoseTurn(withSteps([...patientSteps, "letter", "review"])), { owner: "coordinator", step: "filed" });
assert.equal(whoseTurn(withSteps([...patientSteps, "letter", "review", "filed", "granted"])), null, "granted: nobody's turn");
assert.deepEqual(progress(withSteps(["details", "passport"])), { done: 2, total: 8 });

// Who is told.
const allPatient = withSteps(patientSteps);
assert.deepEqual(handoffs(withSteps(["details", "passport", "photo"]), allPatient), [
  { to: "hospital", step: "letter" },
  { to: "coordinator", step: "letter" },
], "last patient document: the hospital and the coordinator are asked for the letter");
assert.deepEqual(handoffs(withSteps(["details"]), withSteps(["details", "passport"])), [], "still the patient's turn: nobody is emailed");
assert.deepEqual(handoffs(allPatient, withSteps([...patientSteps, "letter"])), [{ to: "coordinator", step: "review" }], "letter in: the coordinator's turn");
assert.deepEqual(handoffs(withSteps([...patientSteps, "letter"]), withSteps([...patientSteps, "letter", "review"])), [], "still the coordinator's turn");
const sentBack: VisaFile = { ...allPatient, steps: { ...allPatient.steps, photo: { status: "rejected", fileId: "f", note: "Background must be white", at: "x", by: "desk" } } };
assert.deepEqual(handoffs(allPatient, sentBack), [{ to: "patient-rejected", step: "photo" }], "a document sent back: the patient is told");
const granted = withSteps([...patientSteps, "letter", "review", "filed", "granted"]);
assert.deepEqual(handoffs(withSteps([...patientSteps, "letter", "review", "filed"]), granted), [{ to: "patient-granted", step: "granted" }]);

// Details.
const good = {
  fullName: "DILNOZA KARIMOVA",
  dateOfBirth: "1980-04-02",
  placeOfBirth: "Tashkent",
  nationality: "Uzbekistan",
  passportNumber: "FA1234567",
  passportIssued: "2020-01-10",
  passportExpires: "2030-01-09",
  passportPlace: "Tashkent",
  homeAddress: "12 Amir Temur St, Tashkent",
  fatherName: "Karim",
  motherName: "Malika",
  maritalStatus: "Married",
  profession: "Teacher",
  arrivalDate: "2027-02-01",
  arrivalPort: "Delhi",
};
assert.deepEqual(detailProblems(good, "2026-12-15"), {});
assert.equal(detailProblems({ ...good, motherName: " " }, "2026-12-15").motherName, "missing");
assert.equal(detailProblems({ ...good, dateOfBirth: "02/04/1980" }, "2026-12-15").dateOfBirth, "date");
assert.equal(detailProblems({ ...good, passportExpires: "2027-06-30" }, "2026-12-15").passportExpires, "expiry", "less than six months after arrival");
assert.equal(detailProblems({ ...good, passportExpires: "2027-08-01" }, "2026-12-15").passportExpires, undefined, "six months after arrival is enough");

// When the visa is Shifain's to file.
// Visa support chosen: the plan's package, unless the patient switched it.
assert.equal(visaSupportChosen({ plan: { suggestedPackage: ["visa-support", "flights"] } }), true);
assert.equal(visaSupportChosen({ plan: { suggestedPackage: ["visa-support"] }, preferences: { packages: { "visa-support": false } } }), false, "the patient switched it off");
assert.equal(visaSupportChosen({ plan: { suggestedPackage: [] }, preferences: { packages: { "visa-support": true } } }), true, "the patient switched it on");
assert.equal(visaSupportChosen({}), false);

// Who needs a visa: nobody already in India; Nepal, Bhutan and the Maldives confirm; everyone else applies or uploads.
assert.equal(visaRequirement("India"), "domestic");
assert.equal(visaRequirement(" india "), "domestic");
for (const country of ["Nepal", "Bhutan", "Maldives"]) assert.equal(visaRequirement(country), "visa-free", country);
for (const country of ["Uzbekistan", "Kazakhstan", "Bangladesh", "Nigeria"]) assert.equal(visaRequirement(country), "visa", country);
const from = (country: string, extra: Record<string, unknown> = {}) => ({ patient: { country }, ...extra });
assert.equal(visaNeeded(from("India", { plan: { suggestedPackage: ["visa-support"] } })), false, "an Indian patient never gets a visa step, whatever the planner suggested");
assert.equal(visaNeeded(from("Uzbekistan")), true);
assert.equal(visaPath(from("India")), "none");
assert.equal(visaPath(from("Nepal")), "confirm", "visa-free: the patient confirms");
assert.equal(visaPath(from("Nepal", { visa: { route: "exempt" } })), "exempt");
assert.equal(visaPath(from("Maldives", { visa: { route: "apply" } })), "apply", "a long stay from the Maldives can still apply");
assert.equal(visaPath(from("Uzbekistan")), "choose", "a visa is needed and nothing chosen: apply with us or upload your own");
assert.equal(visaPath(from("Uzbekistan", { plan: { suggestedPackage: ["visa-support"] } })), "apply", "visa support in the plan: Shifain applies");
assert.equal(visaPath(from("Uzbekistan", { plan: { suggestedPackage: ["visa-support"] }, visa: { route: "own" } })), "own", "uploading their own visa is always open");
assert.equal(visaPath(from("Uzbekistan", { visa: { route: "exempt" } })), "choose", "'no visa needed' is not accepted from a country that needs one");
assert.deepEqual(routesFor("India"), []);
assert.deepEqual(routesFor("Bhutan"), ["exempt", "apply", "own"]);
assert.deepEqual(routesFor("Uzbekistan"), ["apply", "own"]);

// The planner's suggestion: no visa support for a patient already in India.
assert.deepEqual(fitPackagesToCountry(["visa-support", "flights"], "India"), ["flights"]);
assert.deepEqual(fitPackagesToCountry(["visa-support", "flights"], "Uzbekistan"), ["visa-support", "flights"]);

// A visa the patient already holds: number and a future expiry.
assert.deepEqual(ownVisaProblems({ number: "E123", validUntil: "2027-03-01" }, "2026-12-16"), []);
assert.deepEqual(ownVisaProblems({ number: " ", validUntil: "soon" }, "2026-12-16"), ["number", "date"]);
assert.deepEqual(ownVisaProblems({ number: "E123", validUntil: "2026-12-01" }, "2026-12-16"), ["expired"]);

console.log("visa: steps, whose turn, hand-offs and passport details pass");
