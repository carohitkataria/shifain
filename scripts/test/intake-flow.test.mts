/**
 * From an upload to a price the patient accepts, against the in-memory
 * database: the draft and who may open it, confirming with a code, what a
 * hospital is shown and when, its reply, and accepting once. Nothing is sent
 * anywhere. Run with the scenario hooks.
 */
import assert from "node:assert/strict";
const { resetFakeDb, fakeCollection } = await import("./fakes/db.mts");
const { resetFakeCookies, fakeCookieJar } = await import("./fakes/next-headers.mts");
const intake = await import("../../src/lib/intake-flow.ts");
const options = await import("../../src/lib/case-options.ts");
const { removeUnconsentedReports } = await import("../../src/lib/reports.ts");
const { checkPassword } = await import("../../src/lib/patient-password.ts");
const { recordPartnerLeads } = await import("../../src/lib/partner-leads.ts");
const { normaliseReading } = await import("../../src/lib/case-reader-rules.ts");
const { flowOf } = await import("../../src/lib/flow-rules.ts");

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- stored documents of any shape
const caseNow = (id: string) => structuredClone(fakeCollection("cases").find((item) => item._id === id)) as Any;

resetFakeDb({
  hospitals: [
    { _id: "h1", name: "Star Hospital", city: "Delhi", publication: { state: "published" }, internationalDesk: { email: "desk@hospital.example" } },
    { _id: "h2", name: "Second Hospital", city: "Chennai", publication: { state: "published" }, internationalDesk: null },
  ],
});
resetFakeCookies();

// ---- the draft
const draft = await intake.startDraft({ locale: "en", country: "Uzbekistan", requested: null });
assert.ok(draft.consentAt, "agreed before anything is uploaded");
assert.equal((await intake.currentDraft())?._id, draft._id);
const sealed = fakeCookieJar().get("shifain_intake")!;
resetFakeCookies({ shifain_intake: `${draft._id}.wrong` });
assert.equal(await intake.currentDraft(), null, "a case number alone opens nothing");
resetFakeCookies({ shifain_intake: sealed });

// Two readings put on the draft as the reader would leave them.
const reading = normaliseReading(
  {
    readable: true, title: "MRI of the knee", date: "2026-12-01",
    name: { text: "Malika Karimova", en: "Malika Karimova", page: 1, sure: "clear" },
    contacts: [{ role: "patient", name: "", phone: "+998901234567", city: "" }, { role: "lab", name: "Akfa Lab", phone: "+998712000011", city: "Tashkent" }],
    diagnosis: [{ text: "Knee arthritis in Karimova", en: "Knee arthritis in Karimova", page: 1, sure: "unsure" }],
    labs: [{ name: "HbA1c", value: "8.1", unit: "%", low: "4", high: "6", range: "4-6", page: 1, sure: "unsure" }],
  },
  { fileId: "f1", filename: "mri.pdf" },
  "2026-12-30",
);
const stored = fakeCollection("cases").find((item) => item._id === draft._id) as Any;
stored.intake.readings = [reading];
stored.reports = [{ id: "f1", filename: "mri.pdf", mediaType: "application/pdf", bytes: 10 }];

await recordPartnerLeads([reading]);
await recordPartnerLeads([reading]);
const [lead] = fakeCollection("partner_leads") as Any[];
assert.equal(fakeCollection("partner_leads").length, 1);
assert.equal(lead.seen, 2);
assert.doesNotMatch(JSON.stringify(lead), new RegExp(`Karimova|${draft._id}|arthritis|998901234567`), "a partner contact says nothing about a patient");

const saved = await intake.saveCorrections(caseNow(draft._id), { values: { sex: "female", country: "Uzbekistan", city: "Samarkand" }, helper: { name: "Aziz", relation: "son" } });
assert.equal(saved.patient.city, "Samarkand");
assert.equal(saved.patient.phone, "+998901234567", "the draft keeps the number, so the team can offer help");
assert.deepEqual(intake.missingFor(saved), []);

// ---- the code
assert.deepEqual(await intake.confirmDraft(caseNow(draft._id), { code: "", password: "" }), { ok: false, why: "code" }, "no code, no case");
const code = (await intake.sendCode(caseNow(draft._id))) as { status: string; code: string };
assert.equal(code.status, "dev");
assert.equal(((await intake.confirmDraft(caseNow(draft._id), { code: code.code === "000000" ? "111111" : "000000", password: "correct horse" })) as Any).why, "code");
const done = (await intake.confirmDraft(caseNow(draft._id), { code: code.code, password: "correct horse" })) as Any;
assert.deepEqual([done.ok, done.account], [true, "new"]);
assert.ok(await checkPassword("+998901234567", "correct horse"), "the password signs in with the mobile number");
let record = caseNow(draft._id);
assert.notEqual(record.status, "draft");
assert.equal(record.caseFile.helper.name, "Aziz");
assert.doesNotMatch(record.description, /Malika|\+998/, "the planner is not given a name or number");
assert.ok(record.caseFile.marks.diagnosis, "still marked for the coordinator after the patient's yes");
assert.equal(await intake.currentDraft(), null);

// ---- the hospital
Object.assign(fakeCollection("cases").find((item) => item._id === draft._id)!, { status: "planned", plan: { specialtyCode: null, diseaseCode: null, recommendedTreatmentCode: null } });
record = caseNow(draft._id);
const { shown, more } = await options.optionsFor(record);
assert.equal(shown.length + more.length, 2);
assert.doesNotMatch(JSON.stringify([...shown, ...more]), /commission|star(red)?"/i, "commission never reaches the patient's browser");
assert.equal(await options.chooseHospital(record, { hospitalId: "nope", doctorId: null, alsoAsk: [] }), "gone");
assert.equal(await options.chooseHospital(record, { hospitalId: "h1", doctorId: null, alsoAsk: ["h2"] }), "ok");
record = caseNow(draft._id);
const [one, two] = flowOf(record).requests;
assert.equal((await options.sendToHospital(record, one.id)).result, "unchecked", "a coordinator checks the file first");
await options.checkCaseFile(record, { english: { diagnosis: "Knee arthritis in Karimova, call +998 90 123 45 67" }, labs: {}, checked: true }, "Dilnoza");
record = caseNow(draft._id);
assert.equal((await options.sendToHospital(record, two.id)).result, "no-email");

const view = options.hospitalView(record, one);
assert.doesNotMatch(JSON.stringify(view), new RegExp(`Karimova|Malika|Aziz|${draft._id}|123 45 67`), "the hospital's page has no name, number or case number");
assert.equal(view.labs[0].status, "high");
assert.match(JSON.stringify(view.fields), /Knee arthritis/);

assert.equal(await options.requestForToken("x".repeat(32)), null);

// ---- the reply, and the patient's yes
const reply = { kind: "quote", price: 4500, currency: "USD" as const, stayDays: 5, doctorName: null, includes: null, note: null };
assert.equal(await options.saveHospitalReply(record, one, { ...reply, price: null }, "hospital"), "price");
assert.equal(await options.saveHospitalReply(record, one, reply, "hospital"), null);
const before = caseNow(draft._id);
const seen = flowOf(before).requests[0].reply!.at;
assert.equal(flowOf(before).requests[1].reply, null, "the other hospital's request is untouched");
assert.equal(await options.acceptQuote(before, one.id, "2020-01-01T00:00:00.000Z"), false, "a price that changed meanwhile is not accepted unseen");
assert.equal(await options.acceptQuote(before, one.id, seen), true);
assert.equal(await options.acceptQuote(before, one.id, seen), false, "accepted once");
record = caseNow(draft._id);
assert.equal(record.status, "confirmed");
assert.equal(record.billing.quote, 4500);
assert.equal(await options.saveHospitalReply(record, one, { ...reply, price: 9000 }, "hospital"), "closed", "the price no longer moves");

// ---- files kept without consent
resetFakeDb({
  cases: [
    { _id: "OLD1", status: "draft", consentAt: null, createdAt: "2026-11-01T00:00:00.000Z", patient: { name: "Kept" } },
    { _id: "OLD2", status: "draft", consentAt: "2026-11-01T00:00:00.000Z", createdAt: "2026-11-01T00:00:00.000Z" },
    { _id: "OLD3", status: "draft", createdAt: "2026-11-01T00:00:00.000Z" },
    { _id: "NEW1", status: "draft", consentAt: null, createdAt: "2026-12-20T00:00:00.000Z" },
  ],
  case_reports: ["OLD1", "OLD2", "OLD3", "NEW1"].map((reference) => ({ _id: `${reference}-f`, reference })),
});
assert.equal(await removeUnconsentedReports(new Date("2026-12-30T00:00:00Z")), 1);
assert.deepEqual(fakeCollection("case_reports").map((item) => item.reference), ["OLD2", "OLD3", "NEW1"], "only files without consent, after thirty days");
assert.equal(fakeCollection("cases").length, 4, "nothing else is deleted");
assert.equal((fakeCollection("cases")[0] as Any).patient.name, "Kept");

// ---- which hospitals are suggested: the branch specialised in the condition, then the ones that also treat it, nearer first
const branch = (_id: string, city: string, specialtyCodes: string[]) => ({ _id, name: _id, city, specialtyCodes, publication: { state: "published" } });
resetFakeDb({
  specialties: [
    { _id: "cardiology", name: { en: "Cardiology", ru: "Кардиология", uz: "Kardiologiya" }, categoryCode: "cardiac-care", order: 0 },
    { _id: "cardiac-surgery", name: { en: "Cardiac surgery", ru: "Кардиохирургия", uz: "Yurak jarrohligi" }, categoryCode: "cardiac-care", order: 1 },
    { _id: "ent", name: { en: "ENT", ru: "ЛОР", uz: "LOR" }, categoryCode: "ent", order: 2 },
  ],
  diseases: [{ _id: "cad", primarySpecialtyCode: "cardiology", specialtyCodes: ["cardiology"], categoryCode: "cardiac-care" }],
  hospitals: [branch("south", "Chennai", ["cardiology"]), branch("ent", "Delhi", ["ent"]), branch("north", "Delhi", ["cardiology"]), branch("heart", "Chennai", ["cardiology"]), branch("draft", "Delhi", ["cardiology"])].map((item) =>
    item._id === "draft" ? { ...item, publication: { state: "research" } } : item,
  ),
  hospital_specialty_map: [
    { _id: "1", hospitalId: "heart", specialtyCode: "cardiology", isCentreOfExcellence: true },
    { _id: "2", hospitalId: "north", specialtyCode: "cardiology", isCentreOfExcellence: false },
    { _id: "3", hospitalId: "ent", specialtyCode: "ent", isCentreOfExcellence: true },
  ],
});
const suggestedFor = async (country: string, extra: Any = {}) => options.optionsFor({ patient: { country }, plan: { diseaseCode: "cad", specialtyCode: "cardiology" }, ...extra } as Any);
const fromTashkent = await suggestedFor("Uzbekistan");
assert.deepEqual(fromTashkent.shown.map((item) => item.id), ["heart", "north", "south"]);
assert.deepEqual(fromTashkent.more.map((item) => item.id), ["ent"], "one with nothing for the condition waits under see all");
assert.equal(fromTashkent.shown[0].suggested, true);
assert.equal(fromTashkent.shown[0].excels?.en, "Cardiology");
assert.equal(fromTashkent.shown[1].excels, null);
assert.deepEqual((await suggestedFor("Sri Lanka")).shown.map((item) => item.id), ["heart", "south", "north"], "the nearer of two equals depends on where they come from");
assert.equal((await suggestedFor("Uzbekistan", { requested: { hospitalId: "south" } })).shown[0].id, "south", "a hospital they came for stays first");
assert.equal((await options.optionsFor({ patient: { country: "Uzbekistan" }, plan: null } as Any)).shown.length, 4, "no condition known yet: all are offered");

console.log("intake: draft, code, case file, hospital view, reply, acceptance and consent clean-up pass");
