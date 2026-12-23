/**
 * The patient journey, without a database: the to-do list, the calendar the
 * plan creates, the plan status tiles, the journey stepper and
 * the messenger suggested for a country.
 *
 *   node --experimental-strip-types scripts/test/journey.test.mts
 */
import assert from "node:assert/strict";
import {
  familyPassportNeeded,
  calendarEvents,
  contactChannels,
  documentList,
  nextEvent,
  notificationFeed,
  planDayNumber,
  planTiles,
  rideStep,
  stagesDone,
  suggestedMessenger,
  todoList,
  type CaseView,
} from "../../src/lib/journey-rules.ts";

const NOW = "2026-10-20T10:00:00.000Z";
const plan = {
  itinerary: [
    { day: "Day 1", title: "Arrive", detail: "Pickup" },
    { day: "Day 2", title: "Consultation", detail: "Tests" },
    { day: "Days 3–4", title: "Surgery", detail: "Theatre" },
  ],
  suggestedPackage: ["flights", "airport-transfers", "accommodation"],
  missingReports: ["Blood tests"],
};
const base: CaseView = { _id: "SH-1", status: "confirmed", plan, reports: [] };

// messenger by country
assert.equal(suggestedMessenger("UZ"), "telegram");
assert.equal(suggestedMessenger("kz"), "telegram");
assert.equal(suggestedMessenger("KE"), "whatsapp");
assert.equal(suggestedMessenger(null), "whatsapp");
assert.deepEqual(contactChannels(undefined, "UZ"), { channels: ["telegram", "email"], main: "telegram" });
assert.deepEqual(contactChannels({ channels: ["whatsapp", "call"], mainChannel: "call" }, "UZ"), { channels: ["whatsapp", "call"], main: "call" });
assert.deepEqual(contactChannels({ channels: ["email"], mainChannel: "telegram" }, "UZ"), { channels: ["email"], main: "email" });

// the plan's day labels
assert.equal(planDayNumber("Day 1"), 1);
assert.equal(planDayNumber("Days 3–4"), 3);
assert.equal(planDayNumber("Arrival"), null);

// without an arrival, the plan's days are on the calendar but not dated
let events = calendarEvents(base);
assert.equal(events.filter((event) => event.source === "plan").length, 3);
assert.ok(events.every((event) => event.date === null));

// with an arrival, they are dated from it; a day the desk booked is not doubled
const booked: CaseView = {
  ...base,
  journey: [
    { id: "a", kind: "flight-in", title: "Land", status: "booked", date: "2026-11-02", time: "05:55", place: "DEL", detail: null, bring: null, updatedAt: NOW },
    { id: "b", kind: "procedure", title: "Surgery", status: "booked", date: "2026-11-04", time: "08:00", place: "OT 2", detail: null, bring: null, updatedAt: NOW },
    { id: "c", kind: "other", title: "Cancelled thing", status: "cancelled", date: "2026-11-05", time: null, place: null, detail: null, bring: null, updatedAt: NOW },
  ],
};
events = calendarEvents(booked);
assert.deepEqual(
  events.map((event) => [event.date, event.source, event.title]),
  [
    ["2026-11-02", "journey", "Land"],
    ["2026-11-03", "plan", "Consultation"],
    ["2026-11-04", "journey", "Surgery"],
  ],
);
assert.equal(nextEvent(events, "2026-11-03")?.title, "Consultation");
assert.equal(nextEvent(events, "2026-11-04", "09:00"), null);

// rides, calls and the patient's own entries join the calendar
events = calendarEvents({
  ...booked,
  rides: [{ id: "r", to: "hospital", address: null, when: "2026-11-03T08:30", passengers: 2, status: "assigned", driverId: null, note: null, requestedAt: NOW, updatedAt: NOW }],
  appointments: [{ id: "k", kind: "doctor", date: "2026-11-03", window: "afternoon", status: "requested", updatedAt: NOW, requestedAt: NOW }],
  events: [{ id: "m", kind: "family", title: "Son arrives", date: "2026-11-06", time: "14:00", tellDesk: true, createdAt: NOW }],
});
assert.deepEqual(
  events.filter((event) => event.date === "2026-11-03").map((event) => `${event.time} ${event.source}`),
  ["08:30 ride", "14:00 call", "null plan"],
);
assert.ok(events.some((event) => event.source === "mine" && event.date === "2026-11-06"));

// the to-do list: the patient's own first, then what the desk is doing
const todo = todoList({
  ...booked,
  tasks: [{ id: "t", title: "Sign consent", detail: null, due: "2026-10-30", owner: "patient", section: "documents", status: "open", createdAt: NOW, doneAt: null }],
  rides: [{ id: "r", to: "hotel", address: null, when: "now", passengers: 1, status: "on-the-way", driverId: null, note: null, requestedAt: NOW, updatedAt: NOW }],
  family: [{ id: "f", name: "Dilnoza", relation: "spouse", phone: null, email: null, travelling: true, access: [], passport: "missing", addedAt: NOW }],
  billing: { quote: 1000, currency: "USD", lines: [], payments: [{ id: "p", amount: 400, method: "card", at: NOW, note: null }], dueNote: null },
});
assert.deepEqual(
  todo.map((item) => `${item.owner}:${item.kind}`).sort(),
  ["desk:ride", "patient:balance", "patient:document", "patient:family-passport", "patient:missing-report", "patient:task"].sort(),
);
assert.equal(todo.find((item) => item.kind === "balance")?.title, "600");
assert.equal(todo.at(-1)?.owner, "desk");
assert.equal(rideStep("requested"), 0);
assert.equal(rideStep("arrived"), 3);
assert.equal(rideStep("completed"), 4);

// a passport is always on the checklist
assert.deepEqual(documentList(base).map((doc) => [doc.key, doc.status]), [["passport", "needed"]]);

// plan tiles: what is booked, what is still to do, what is not part of this plan
const tiles = planTiles({ ...booked, documents: [{ key: "visa", status: "issued", reportId: null, note: null, updatedAt: NOW }] }, { driver: "Ravi", hotel: null, interpreter: null });
const tile = (key: string) => tiles.find((item) => item.key === key)!;
assert.equal(tile("visa").status, "off"); // visa support is not in this plan's package
assert.equal(tile("flights").status, "ok"); // a booked inbound flight counts as done on the plan
assert.equal(tile("pickup").status, "ok");
assert.equal(tile("hotel").status, "due");
assert.equal(tile("interpreter").status, "off");
assert.equal(tile("balance").status, "tbd"); // no confirmed price yet: not decided, never "not needed"
// before any plan, nothing reads "not needed": the package is simply not decided yet
const unplanned = planTiles({ ...booked, plan: null }, { driver: null, hotel: null, interpreter: null });
assert.equal(unplanned.find((item) => item.key === "visa")!.status, "tbd");
assert.equal(unplanned.find((item) => item.key === "interpreter")!.status, "tbd");

// the journey stepper
assert.equal(stagesDone(base, "2026-10-20"), 1); // plan, no visa yet
assert.equal(stagesDone({ ...booked, documents: [{ key: "visa", status: "issued", reportId: null, note: null, updatedAt: NOW }] }, "2026-11-03"), 3);

// The visa and passport follow where the patient travels from (the patient journey audit, 2026-12-16).
const visaPlan = { ...plan, suggestedPackage: ["visa-support", "flights"] };
const fromCountry = (country: string, extra: Partial<CaseView> = {}): CaseView => ({ ...base, status: "planned", plan: visaPlan, patient: { country }, ...extra });
const visaTile = (record: CaseView) => planTiles(record, { driver: null, hotel: null, interpreter: null }).find((item) => item.key === "visa")!;
// India: no visa step, no passport demanded, and the visa stage is behind them.
const indian = fromCountry("India");
assert.deepEqual([visaTile(indian).status, visaTile(indian).value], ["off", "not-needed"], "India: the visa tile reads 'not needed', never 'upload'");
assert.equal(documentList(indian)[0].status, "optional", "India: a passport is optional");
assert.equal(todoList(indian).some((item) => item.id === "doc-passport" || item.kind === "visa"), false, "India: nothing about a visa or passport on the to-do list");
assert.equal(stagesDone(indian, "2026-10-20"), 2, "India: plan done and the visa stage counts as done");
// Nepal: the patient confirms no visa is needed; once confirmed it is done.
const nepali = fromCountry("Nepal");
assert.deepEqual([visaTile(nepali).status, visaTile(nepali).value], ["due", "confirm"]);
assert.deepEqual(todoList(nepali).filter((item) => item.kind === "visa").map((item) => [item.title, item.section]), [["confirm", "visa"]]);
const confirmed = fromCountry("Nepal", { visa: { route: "exempt" } });
assert.deepEqual([visaTile(confirmed).status, visaTile(confirmed).value], ["ok", "exempt"]);
assert.equal(todoList(confirmed).some((item) => item.kind === "visa"), false);
assert.equal(stagesDone(confirmed, "2026-10-20"), 2);
// A country that needs a visa: with visa support Shifain applies ("applying", not "upload"); without it the patient chooses.
const uzbek = fromCountry("Uzbekistan", { documents: [{ key: "visa", status: "needed", reportId: null, note: null, updatedAt: NOW }] });
assert.deepEqual([visaTile(uzbek).status, visaTile(uzbek).value], ["due", "applying"]);
assert.equal(todoList(uzbek).some((item) => item.id === "doc-visa"), false, "never a bare 'upload your visa': the visa page leads");
assert.equal(visaTile(fromCountry("Uzbekistan", { plan: { ...plan, suggestedPackage: [] } })).value, "choose");
const ownUploaded = fromCountry("Uzbekistan", { visa: { route: "own" }, documents: [{ key: "visa", status: "uploaded", reportId: "f", note: null, updatedAt: NOW }] });
assert.equal(visaTile(ownUploaded).status, "sch", "their own visa uploaded: being checked");
assert.equal(todoList(ownUploaded).some((item) => item.id === "doc-visa" && item.owner === "desk"), true, "the desk is asked to check it");
assert.equal(documentList(uzbek)[0].status, "needed", "crossing a border: a passport is needed");
// A travelling family member: a passport only when the patient crosses a border.
const companion = { id: "m1", name: "Asha", relation: "spouse" as const, phone: null, email: null, travelling: true, access: [], passport: "missing" as const, addedAt: NOW };
assert.equal(familyPassportNeeded(fromCountry("India")), false, "India: family travel without a passport");
assert.equal(todoList(fromCountry("India", { family: [companion] })).some((item) => item.kind === "family-passport"), false, "India: no 'passport needed' for the family");
assert.equal(familyPassportNeeded(fromCountry("Uzbekistan")), true);
assert.equal(todoList(fromCountry("Uzbekistan", { family: [companion] })).some((item) => item.kind === "family-passport"), true, "abroad: the companion's passport is asked for");
assert.equal(familyPassportNeeded({}), true, "no country known: keep asking");

// notifications come from the records' own timestamps, newest first
const feed = notificationFeed(
  { ...booked, billing: { quote: 1000, currency: "USD", lines: [], payments: [{ id: "p", amount: 400, method: "card", at: "2026-10-21T00:00:00.000Z", note: null }], dueNote: null } },
  [{ at: "2026-10-22T00:00:00.000Z", text: "Hello" }],
);
assert.equal(feed[0].kind, "message");
assert.ok(feed.some((item) => item.kind === "payment"));

console.log("journey: calendar, to-do, plan tiles, stepper, notifications and channels pass");
