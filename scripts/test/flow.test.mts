/** The seven steps: where a case is, whose turn it is, what the app opens, and which hospital comes first. No database. */
import assert from "node:assert/strict";
import { emptyFlow, fitOf, partOpen, patientItems, priceLabel, readReply, replyProblem, stepOf, suggestHospitals, type CaseFlow, type HospitalRequest } from "../../src/lib/flow-rules.ts";

const TODAY = "2026-12-30";
const at = "2026-12-29T10:00:00.000Z";
const request = (patch: Partial<HospitalRequest> = {}): HospitalRequest => ({ id: "r1", hospitalId: "h1", hospitalName: "One", city: "Delhi", doctorId: null, doctorName: null, createdAt: at, sentAt: null, reply: null, ...patch });
const quote = { kind: "quote" as const, price: 4500, currency: "USD" as const, stayDays: 5, doctorName: null, includes: null, note: null, at };
const base = { _id: "UZ10000", status: "planned", createdAt: at, updatedAt: at, patient: { name: "A", phone: "", country: "Uzbekistan", email: null }, plan: {}, reports: [] };
const step = (flow: Partial<CaseFlow>, patch: Record<string, unknown> = {}) => stepOf({ ...base, flow: { ...emptyFlow(), ...flow }, ...patch } as never, TODAY);
const choice = { hospitalId: "h1", hospitalName: "One", doctorId: null, doctorName: null, alsoAsk: [], at };

assert.equal(stepOf(null, TODAY).step, 1);
assert.equal(step({}, { status: "draft" }).step, 1);
assert.deepEqual([step({}, { status: "planning", plan: null }).step, step({}, { status: "planning", plan: null }).key], [2, "reading"]);
assert.equal(step({}, { status: "plan-failed", plan: null }).due, "2026-12-31T10:00:00.000Z", "a person replies within 48 hours");
assert.deepEqual(step({}), { step: 3, key: "choose-hospital", turn: "you", due: null });
assert.equal(step({ choice, requests: [request()] }).key, "checking");
assert.equal(step({ choice, requests: [request({ sentAt: at })] }).turn, "hospital");
assert.equal(step({ choice, requests: [request({ sentAt: at, reply: { ...quote, kind: "need-info", price: null } })] }).key, "need-info");
assert.equal(step({ choice, requests: [request({ sentAt: at, reply: { ...quote, kind: "need-info", price: null }, answer: { text: "x", at: "2026-12-29T11:00:00.000Z" } })] }).key, "hospital-reply", "answered: the hospital's turn again");
assert.equal(step({ choice, requests: [request({ sentAt: at, reply: { ...quote, kind: "cannot", price: null } })] }).key, "no-hospital");
assert.deepEqual([step({ choice, requests: [request({ sentAt: at, reply: quote })] }).step, step({ choice, requests: [request({ sentAt: at, reply: quote })] }).key], [4, "decide"]);
const accepted = { choice, requests: [request({ sentAt: at, reply: quote })], accepted: { requestId: "r1", at } };
assert.equal(step(accepted, { status: "confirmed" }).step, 5);
// The visa: the patient's turn until their part is in, then not theirs any more.
const visaSteps = Object.fromEntries(["details", "passport", "photo", "reports"].map((key) => [key, { status: "done", fileId: null, note: null, at, by: "patient" }]));
const onVisa = (steps: object) => step(accepted, { status: "confirmed", documents: [{ key: "passport", status: "uploaded", reportId: null, note: null, updatedAt: at }], visa: { route: "apply", needed: true, details: null, steps, applicationId: null, attendants: 0, updatedAt: at } });
assert.deepEqual([onVisa({ ...visaSteps, photo: undefined }).key, onVisa({ ...visaSteps, photo: undefined }).turn], ["visa", "you"]);
assert.deepEqual([onVisa(visaSteps).key, onVisa(visaSteps).turn], ["visa-waiting", "shifain"], "submitted: the home page no longer says it is their turn");
assert.equal(onVisa({ ...visaSteps, photo: { ...visaSteps.photo, status: "rejected" } }).turn, "you", "a photo sent back is theirs again");
assert.equal(step({ hold: { reason: "price" as never, note: null, at } }).key, "hold");

// Travel stays shut until the patient has accepted; chat, reports and family are always open.
for (const part of ["trip", "visa", "stay", "translate"] as const) {
  assert.equal(partOpen(part, 4), false, `${part} is closed before acceptance`);
  assert.equal(partOpen(part, 5), true);
}
for (const part of ["messages", "reports", "family", "help"] as const) assert.equal(partOpen(part, 1), true);

// The starred hospital first; between stars, the higher commission; the rest never move for commission.
const hospitals = ["a", "b", "c", "d"].map((id) => ({ _id: id, name: id, city: "" }));
const rate = (hospitalId: string, starred = false) => ({ hospitalId, active: true, starred });
const order = (rates: ReturnType<typeof rate>[], pays: [string, number][]) => suggestHospitals(hospitals, rates as never, new Map(pays)).map((item) => item._id).join("");
assert.equal(order([rate("c", true)], [["d", 90]]), "cabd", "commission alone moves nobody");
assert.equal(order([rate("b", true), rate("d", true)], [["b", 5], ["d", 12]])[0], "d");
assert.equal(order([rate("b", true), rate("d", true)], []).slice(0, 2), "bd", "no commission on record: the order they came in");
assert.equal(order([], [["d", 90]]), "abcd");

// Specialised first, then nearer; a hospital that only offers the specialty still follows; one with nothing for it is last.
const excellence: Record<string, string[]> = { b: ["cardiology"], d: ["cardiac-surgery"] };
const offers: Record<string, string[]> = { a: ["cardiology"], b: ["cardiology"], c: ["cardiology"], d: ["cardiology", "cardiac-surgery"], e: ["cardiac-surgery"], f: ["ent"], g: ["cardiology"] };
const km: Record<string, number | null> = { a: 900, b: 2000, c: 100, d: 50, e: 1, f: 1, g: null };
const fit = (id: string, priced = false) => fitOf({ offers: offers[id], excellence: new Set(excellence[id]), specialty: "cardiology", field: ["cardiology", "cardiac-surgery"], priced });
assert.deepEqual(["a", "b", "d", "e", "f"].map((id) => fit(id)), ["treats", "specialised", "related", "field", "none"]);
assert.equal(fit("f", true), "treats", "its own price for the disease means it treats it");
const many = "abcdefg".split("").map((id) => ({ _id: id, name: id, city: "" }));
const ranked = (rates: ReturnType<typeof rate>[], pays: [string, number][] = [], places = km) =>
  suggestHospitals(many, rates as never, new Map(pays), { fit: (item) => fit(item._id), km: (item) => places[item._id] }).map((item) => item._id).join("");
assert.equal(ranked([]), "bdcagef");
assert.equal(ranked([], [["a", 90]]), "bdcagef", "commission alone still moves nobody");
assert.equal(ranked([rate("a", true)]), "abdcgef", "the team's star comes before all");
assert.equal(ranked([rate("a", true), rate("b", true)], [["a", 90], ["b", 1]])[0], "b", "between stars, specialised beats the higher commission");
assert.equal(ranked([rate("a", true), rate("c", true)], [["a", 90], ["c", 1]])[0], "a", "equally suited stars: the higher commission");
assert.equal(ranked([], [], { ...km, b: 1, e: 9000 })[0], "b");

// Two price labels only.
assert.equal(priceLabel(null), "estimate");
assert.equal(priceLabel({ ...quote, kind: "can-treat", price: null }), "estimate");
assert.equal(priceLabel(quote), "confirmed");

// The hospital's form.
const form = (values: Record<string, string>) => readReply(new Map(Object.entries(values)) as never);
assert.equal(form({ kind: "quote", price: "4,500", currency: "EUR", stayDays: "5" }).price, 4500);
assert.equal(form({ kind: "quote", price: "$4500.00", currency: "XXX" }).currency, "USD");
assert.equal(replyProblem(form({ kind: "quote", price: "" })), "price");
assert.equal(replyProblem(form({ kind: "need-info" })), "note");
assert.equal(replyProblem(form({ kind: "maybe" })), "kind");
assert.equal(replyProblem(form({ kind: "cannot" })), null);

// what the patient sees as open: never the team's notes to itself, and no passport before a price is accepted
const item = (kind: string, owner: string) => ({ id: `${kind}-${owner}`, kind, owner, title: "x", sub: null, section: "case", at }) as never;
const open = [item("task", "desk"), item("task", "patient"), item("document", "patient"), item("call", "desk")];
assert.deepEqual(patientItems(open, true).map((entry) => entry.id), ["task-patient", "document-patient", "call-desk"]);
assert.deepEqual(patientItems(open, false).map((entry) => entry.id), ["task-patient", "call-desk"]);

console.log("flow: steps, turns, what is open, suggested hospital, prices and replies pass");
