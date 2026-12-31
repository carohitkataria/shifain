/**
 * The hospital portal's rules: a case's stage for the hospital, the tasks it
 * owes, and its schedule.
 */
import assert from "node:assert/strict";
import { agendaOf, hasMainDates, stageOf, tasksFor, visaSummary, type WorkCase } from "../../src/lib/hospital-work-rules.ts";
import { emptyVisa, type VisaFile } from "../../src/lib/visa-rules.ts";
import type { JourneyItem } from "../../src/lib/journey-rules.ts";

const reply = (kind: "quote" | "need-info" | "cannot" | "can-treat", at = "2026-12-01T10:00:00Z") => ({ kind, price: kind === "quote" ? 4000 : null, currency: "USD" as const, stayDays: null, doctorName: null, includes: null, note: null, at });

// Stages
assert.equal(stageOf({ accepted: null }, { id: "r1", reply: null, answer: null }), "to-answer");
assert.equal(stageOf({ accepted: null }, { id: "r1", reply: reply("quote"), answer: null }), "replied");
assert.equal(stageOf({ accepted: null }, { id: "r1", reply: reply("cannot"), answer: null }), "declined");
assert.equal(stageOf({ accepted: null }, { id: "r1", reply: reply("need-info"), answer: { text: "x", at: "2026-12-01T09:00:00Z" } }), "replied");
assert.equal(stageOf({ accepted: null }, { id: "r1", reply: reply("need-info"), answer: { text: "x", at: "2026-12-02T09:00:00Z" } }), "answer-again");
assert.equal(stageOf({ accepted: { requestId: "r1", at: "x" } }, { id: "r1", reply: reply("quote"), answer: null }), "ours");
assert.equal(stageOf({ accepted: { requestId: "r2", at: "x" } }, { id: "r1", reply: reply("quote"), answer: null }), "lost");

// Visa: the letter is the hospital's turn only once every patient step is done.
const done = { status: "done" as const, fileId: null, note: null, at: "2026-12-03T00:00:00Z", by: "patient" };
const visaReady: VisaFile = { ...emptyVisa(true), route: "apply", steps: { details: done, passport: done, photo: done, reports: done } };
assert.equal(visaSummary("apply", visaReady)?.hospitalTurn, true);
assert.equal(visaSummary("apply", { ...visaReady, steps: { details: done } })?.hospitalTurn, false);
assert.equal(visaSummary("apply", { ...visaReady, steps: { details: done } })?.waitingForPatient, true);
assert.equal(visaSummary("own", visaReady), null);

// Tasks
const item = (kind: JourneyItem["kind"], date: string | null, status: JourneyItem["status"] = "booked"): JourneyItem => ({ id: `${kind}-${date}`, kind, title: kind, status, date, time: "09:00", place: null, detail: null, bring: null, updatedAt: "x" });
const base: WorkCase = { reference: "UZ11111", requestId: "r1", hospitalId: "h1", hospitalName: "H", stage: "to-answer", sentAt: "2026-12-01T00:00:00Z", replyAt: null, answerAt: null, doctorId: null, journey: [], visa: null };
const ours: WorkCase = { ...base, reference: "UZ22222", requestId: "r2", stage: "ours", visa: visaSummary("apply", visaReady) };

const tasks = tasksFor([base, ours], [{ id: "v1", reference: "UZ22222", hospitalId: "h1", doctorName: "Dr A", date: "2026-12-10", start: "10:00", status: "requested" }]);
assert.deepEqual(tasks.map((task) => task.kind).sort(), ["assign-doctor", "confirm-visit", "reply", "set-dates", "visa-letter"]);
// A new case is due 48 hours after it was sent, and comes before undated tasks.
assert.equal(tasks.find((task) => task.kind === "reply")?.due, "2026-12-03T00:00:00.000Z");
assert.equal(tasks.at(-1)?.due, null);
// Nothing is asked of a hospital that declined or lost the case.
assert.equal(tasksFor([{ ...base, stage: "declined" }, { ...base, stage: "lost" }], []).length, 0);
// With a doctor and dates, only the visa letter remains.
assert.deepEqual(tasksFor([{ ...ours, doctorId: "d1", journey: [item("admission", "2026-12-20")] }], []).map((task) => task.kind), ["visa-letter"]);

// Main dates: a cancelled or undated admission does not count.
assert.equal(hasMainDates([item("admission", "2026-12-20", "cancelled"), item("procedure", null)]), false);
assert.equal(hasMainDates([item("procedure", "2026-12-21", "pending")]), true);

// Agenda: only its own patients' hospital items, in range, in order; flights are not the hospital's.
const agenda = agendaOf(
  [{ ...ours, journey: [item("procedure", "2026-12-21"), item("admission", "2026-12-20"), item("flight-in", "2026-12-19"), item("discharge", "2027-02-01")] }, { ...base, journey: [item("admission", "2026-12-20")] }],
  [{ id: "v1", reference: null, hospitalId: "h1", doctorName: "Dr A", date: "2026-12-20", start: "08:00", status: "confirmed" }, { id: "v2", reference: null, hospitalId: "h1", doctorName: null, date: "2026-12-22", start: "08:00", status: "cancelled" }],
  "2026-12-15",
  "2027-01-15",
);
assert.deepEqual(agenda.map((entry) => `${entry.date} ${entry.time} ${entry.label}`), ["2026-12-20 08:00 Doctor visit", "2026-12-20 09:00 Admission", "2026-12-21 09:00 Procedure"]);

console.log("hospital portal: stages, visa turn, tasks and schedule pass");
