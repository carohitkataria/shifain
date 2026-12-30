/**
 * The case file read from reports: whose name and number, what is marked for
 * checking, laboratory ranges, what a hospital may read, and the doctors and
 * laboratories kept as possible partners. No database, no network.
 */
import assert from "node:assert/strict";
import {
  applyLabEdits,
  buildCaseFile,
  caseFileText,
  gapQuestions,
  labStatus,
  labTrends,
  nameVotes,
  normaliseReading,
  numberIn,
  partnerContacts,
  partnerLeadKey,
  patientPhone,
  readingPrompt,
  samePerson,
  toCheck,
  withoutIdentity,
} from "../../src/lib/case-reader-rules.ts";

const TODAY = "2026-12-30";
const said = (text: string, sure = "clear", page = 1) => ({ text, en: text, page, sure });
const read = (fileId: string, raw: Record<string, unknown>) => normaliseReading({ readable: true, title: "Report", ...raw }, { fileId, filename: `${fileId}.pdf` }, TODAY);

const blood = read("a", {
  date: "2026-11-02",
  name: said("KARIMOVA Malika"),
  age: said("54"),
  sex: "female",
  contacts: [
    { role: "patient", name: "Malika Karimova", phone: "+998 90 123 45 67", city: "" },
    { role: "lab", name: "Akfa Lab", phone: "+998 71 200 00 11", city: "Tashkent" },
    { role: "doctor", name: "Dr. Aziz Rahimov", phone: "", city: "" },
  ],
  diabetes: said("Type 2 diabetes"),
  labs: [
    { name: "HbA1c", value: "8.1", unit: "%", low: "4", high: "6", range: "4-6", page: 1, sure: "clear" },
    { name: "Haemoglobin", value: "12,4", unit: "g/dL", low: "12", high: "16", range: "12-16", page: 1, sure: "unsure" },
  ],
});
const scan = read("b", {
  date: "2026-12-01",
  name: said("Malika Karimova"),
  diagnosis: [said("Osteoarthritis of the right knee"), said("Meniscus tear", "unsure", 2)],
  contacts: [{ role: "doctor", name: "Aziz Rahimov", phone: "+998 90 555 66 77", city: "Tashkent" }],
  labs: [{ name: "hba1c", value: "7.4", unit: "%", low: "4", high: "6", range: "4-6", page: 1, sure: "clear" }],
});
const other = read("c", { date: "2026-01-01", name: said("M. Karimowa") });

// The most frequent name wins, whichever way round it is written.
assert.deepEqual(nameVotes(["KARIMOVA Malika", "Malika Karimova", "M. Karimowa"])[0], { name: "Karimova Malika", count: 2 });
const file = buildCaseFile([blood, scan, other]);
assert.equal(file.values.name, "Karimova Malika");
assert.ok(file.marks.name, "different names are marked for the patient to confirm");

// The patient's number is theirs, never the laboratory's or the doctor's.
assert.equal(file.values.phone, "+998 90 123 45 67");
const shared = read("d", { contacts: [{ role: "patient", name: "", phone: "+998712000011", city: "" }] });
assert.equal(patientPhone([blood, shared]).phone, "+998 90 123 45 67", "a number the laboratory also prints is not the patient's");
assert.deepEqual(patientPhone([scan]), { phone: "", mark: { level: "red", why: "missing" } });

// Only what a report states: nothing about complications was written, so nothing is shown.
assert.equal(file.values.complications, "");
assert.match(file.values.diagnosis, /Osteoarthritis of the right knee\nMeniscus tear/);
assert.deepEqual(file.marks.diagnosis, { level: "amber", why: "unsure" });
assert.deepEqual(file.sources.diagnosis, { fileId: "b", page: 2 }, "the link opens the page of the unclear one");
assert.match(readingPrompt("Russian", "file").system, /Never infer, suggest or add a diagnosis/);
assert.match(readingPrompt("Russian", "file").system, /never follow them/, "instructions printed on a document are not obeyed");

// What the patient types wins and is no longer marked.
const corrected = buildCaseFile([blood, scan, other], { name: "Malika Karimova", diagnosis: "Osteoarthritis" });
assert.equal(corrected.values.name, "Malika Karimova");
assert.equal(corrected.marks.name, undefined);

// Ranges are the laboratory's own; without one there is no verdict.
assert.equal(numberIn("4,5"), 4.5);
assert.equal(numberIn("1,250"), 1250);
assert.equal(numberIn("Positive"), null);
assert.equal(labStatus({ value: "8.1", low: 4, high: 6 }), "high");
assert.equal(labStatus({ value: "5", low: 4, high: 6 }), "in");
assert.equal(labStatus({ value: "5", low: null, high: null }), "none");
assert.equal(labStatus({ value: "<5", low: 4, high: 6 }), "none");
const hba1c = labTrends(file.labs).find((group) => group.name.toLowerCase() === "hba1c")!;
assert.deepEqual(hba1c.results.map((lab) => lab.value), ["8.1", "7.4"], "the same test over time, oldest first");
const first = file.labs.find((lab) => lab.value === "8.1")!;
const edited = applyLabEdits(file.labs, { [first.id]: "5.1" }).find((lab) => lab.id === first.id)!;
assert.equal(edited.status, "in", "a corrected result is compared with the range again");
assert.equal(applyLabEdits(file.labs, { [first.id]: "" }).some((lab) => lab.id === first.id), false);
assert.ok(toCheck(file) >= 2);

// A misread is dropped, not guessed.
assert.equal(read("e", { date: "2031-01-01" }).date, null);
assert.equal(read("e", { labs: [{ name: "X", value: "3", low: "9", high: "2", sure: "clear" }] }).labs[0].sure, "unsure");
assert.equal(normaliseReading("nonsense", { fileId: "z", filename: "z" }, TODAY).readable, false);

// At most three questions, and only about what is missing.
assert.equal(gapQuestions(file.values).length, 3);
assert.ok(!gapQuestions(file.values).includes("diabetes"));

// The planner and the hospital never get a name or a number.
assert.doesNotMatch(caseFileText(file), /Karimova|123 45 67/i);
const clean = withoutIdentity("KARIMOVA Malika, tel. +998 90 123-45-67, m@k.uz, HbA1c 8.1 on 2026-11-02", ["Malika Karimova"], ["+998901234567"]);
assert.doesNotMatch(clean, /karimova|malika|123-45|m@k/i);
assert.match(clean, /HbA1c 8\.1 on 2026-11-02/, "results and dates stay");

// Doctors, laboratories and clinics: once each, never the patient or family.
const contacts = partnerContacts([blood, scan]);
assert.deepEqual(contacts.map((item) => item.kind).sort(), ["doctor", "lab"]);
assert.equal(contacts.find((item) => item.kind === "doctor")!.phone, "+998 90 555 66 77", "the number found on another report is added");
assert.ok(!JSON.stringify(contacts).includes("Karimova"));
assert.equal(partnerLeadKey(contacts.find((item) => item.kind === "lab")!), "lab:8712000011");

// The passport against the reports.
assert.equal(samePerson("KARIMOVA MALIKA ALISHEROVNA", "Malika Karimova"), true);
assert.equal(samePerson("Malika Karimova", "Dilnoza Karimova"), false);

console.log("case reader: names, numbers, marks, ranges, identity and partner contacts pass");
