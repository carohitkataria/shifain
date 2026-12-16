/**
 * Hospital and doctor questions answered from the catalogue when no AI is
 * answering (src/lib/assistant/directory-rules.ts), and the scripted intake
 * not taking a question for the patient's description of their illness.
 */
import assert from "node:assert/strict";
import { directoryQuestion, directoryReply, doctorsForAsk, placeIn, specialtyLabel } from "../../src/lib/assistant/directory-rules.ts";
import { isQuestion, scriptedIntake } from "../../src/lib/voice-agent.ts";

const published = { publication: { state: "published" } };
const hospitals = [
  { ...published, _id: "h-artemis", name: "Artemis Hospital", city: "Gurgaon", specialtyCodes: ["cardiology", "obstetrics-gynaecology"], accreditations: [] },
  { ...published, _id: "h-kokilaben", name: "Kokilaben Hospital", city: "Mumbai", specialtyCodes: ["orthopaedics"], accreditations: [] },
  { publication: { state: "research" }, _id: "h-apollo", name: "Apollo Delhi", city: "Delhi", specialtyCodes: ["cardiology"], accreditations: [] },
];
const specialties = [
  { _id: "cardiology", name: { en: "Cardiology" } },
  { _id: "cardiac-surgery", name: { en: "Cardiac Surgery" } },
  { _id: "orthopaedics", name: { en: "Orthopaedics" } },
  { _id: "obstetrics-gynaecology", name: { en: "Obstetrics & Gynaecology" } },
];
const cities = ["Delhi", "Gurgaon", "Mumbai", "Chennai"];

// The two questions from the owner's screenshot.
const best = directoryQuestion("Which hospital is best for cardiology?", cities, specialties, "en");
assert.ok(best, "a best-hospital question is a directory question");
assert.equal(best.kind, "hospitals");
assert.ok(best.best);
assert.ok(best.specialtyCodes.includes("cardiology"));
const bestReply = directoryReply({ ask: best, hospitals, specialtyName: specialtyLabel(best, specialties), lang: "en" });
assert.match(bestReply, /don't rank hospitals/);
assert.match(bestReply, /Artemis Hospital \(Gurgaon\)/);
assert.doesNotMatch(bestReply, /Apollo/, "a research-stage hospital is never named");
assert.doesNotMatch(bestReply, /Kokilaben/, "only hospitals for the asked specialty");

const near = directoryQuestion("What are the hospitals available near delhi?", cities, specialties, "en");
assert.ok(near);
assert.ok(near.cities.includes("gurgaon"), "near Delhi includes Gurugram");
const nearReply = directoryReply({ ask: near, hospitals, specialtyName: "", lang: "en" });
assert.match(nearReply, /Delhi and around \(NCR\)/);
assert.match(nearReply, /Artemis Hospital/);
assert.doesNotMatch(nearReply, /Kokilaben|Apollo/);

// Other spellings and languages.
assert.deepEqual(placeIn("hospitals in Gurugram", cities, "en")?.cities, ["gurgaon"]);
assert.deepEqual(placeIn("hospitals in Bengaluru", [...cities, "Bangalore"], "en")?.cities, ["bangalore"]);
const ru = directoryQuestion("Какие клиники в Дели лечат сердце?", cities, specialties, "ru");
assert.ok(ru && ru.specialtyCodes.includes("cardiology") && ru.cities.includes("gurgaon"));
assert.match(directoryReply({ ask: ru, hospitals, specialtyName: "Cardiology", lang: "ru" }), /Больницы, с которыми мы работаем/);
const uz = directoryQuestion("Yurak uchun qaysi kasalxonalar bor?", cities, specialties, "uz");
assert.ok(uz && uz.specialtyCodes.includes("cardiology"));

// A place with no partner hospital says so, and offers the ones we have.
const chennai = directoryQuestion("Which cardiology hospitals are in Chennai?", cities, specialties, "en");
assert.ok(chennai);
const chennaiReply = directoryReply({ ask: chennai, hospitals, specialtyName: "Cardiology", lang: "en" });
assert.match(chennaiReply, /don't have a partner hospital in Chennai/);
assert.match(chennaiReply, /Artemis Hospital/);

// Doctors: only listed doctors at published hospitals.
const doctorsAsk = directoryQuestion("Which gynecologist doctors do you have?", cities, specialties, "en");
assert.ok(doctorsAsk && doctorsAsk.kind === "doctors" && doctorsAsk.specialtyCodes.includes("obstetrics-gynaecology"));
const rows = doctorsForAsk({
  ask: doctorsAsk,
  hospitals,
  doctors: [
    { ...published, _id: "d-1", name: "Dr Listed", consentToList: true, specialtyCode: "obstetrics-gynaecology" },
    { ...published, _id: "d-2", name: "Dr Unlisted", consentToList: false, specialtyCode: "obstetrics-gynaecology" },
  ],
  links: [{ hospitalId: "h-artemis", doctorId: "d-1" }, { hospitalId: "h-artemis", doctorId: "d-2" }],
  schedules: [],
  specialties,
});
assert.deepEqual(rows.map((row) => row.name), ["Dr Listed"]);
assert.match(directoryReply({ ask: doctorsAsk, hospitals, doctorRows: rows, specialtyName: "Obstetrics & Gynaecology", lang: "en" }), /Dr Listed — Obstetrics & Gynaecology, Artemis Hospital/);

// Not directory questions: an illness described, or no hospital or doctor asked about.
assert.equal(directoryQuestion("My father has had chest pain for two months and the doctor found a blocked artery", cities, specialties, "en"), null);
assert.equal(directoryQuestion("How long is the stay for a knee replacement?", cities, specialties, "en"), null);

// The scripted intake never takes a question for the condition.
assert.ok(isQuestion("What are the hospitals available near delhi?"));
assert.ok(!isQuestion("My mother has had knee pain for three years and can no longer walk far"));
const asked = scriptedIntake("What are the hospitals available near delhi?", { treatment: "cardiac-care" });
assert.equal(asked.extracted.condition, undefined);
assert.notEqual(asked.extracted.readyToSubmit, true);
assert.match(asked.reply, /coordinator will answer/);
const described = scriptedIntake("My mother has had knee pain for three years and can no longer walk far", {});
assert.ok(described.extracted.condition);

console.log("directory: hospital and doctor questions, places, no ranking and questions kept out of the intake pass");
