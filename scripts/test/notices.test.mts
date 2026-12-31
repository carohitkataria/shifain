/**
 * What the bell, the bar and "Needs you now" say is waiting (notice-rules.ts),
 * and the whole console reading (console.ts) over a made-up database.
 */
import assert from "node:assert/strict";
const { resetFakeDb, fakeCollection } = await import("./fakes/db.mts");
const { caseNotices, chatNotice, chatWaiting, isUnassigned, waited, byUrgency } = await import("../../src/lib/notice-rules.ts");

const now = Date.now();
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const today = new Date(now).toISOString().slice(0, 10);
const link = (reference: string, part?: string) => `${reference}#${part ?? ""}`;
const record = (patch: object = {}) => ({ _id: "KE1", status: "planning" as const, createdAt: ago(5), statedNeed: "Knee", patient: { name: "Amina Otieno", country: "Kenya", phone: "+254700000001" }, ...patch });
const owner = (patch: object) => caseNotices(record(patch), { audience: "owner", today, now, link });
const desk = (patch: object) => caseNotices(record(patch), { audience: "coordinator", today, now, link });
const keys = (list: { key: string }[]) => list.map((item) => item.key.split(":")[0]);

// A new case is one nobody owns, whatever its stage: every channel opens it as "planning".
for (const status of ["new", "planning", "planned", "confirmed"]) assert.deepEqual(keys(owner({ status })), ["unassigned"], status);
assert.deepEqual(keys(owner({ status: "closed" })), []);
assert.deepEqual(keys(owner({ care: { coordinatorId: "c1" } })), []);
assert.equal(isUnassigned({ status: "draft" }), false);

// Somebody still typing their code is left alone; after twenty minutes they need a call; after two weeks it is history.
assert.deepEqual(keys(owner({ status: "draft" })), []);
assert.deepEqual(keys(owner({ status: "draft", createdAt: ago(25) })), ["draft"]);
assert.deepEqual(keys(owner({ status: "draft", createdAt: ago(60 * 24 * 15) })), []);
assert.deepEqual(keys(owner({ status: "draft", createdAt: ago(25), patient: { name: "A patient", country: "Kenya" } })), [], "nobody to call without a number or an email");

// A coordinator is told about a patient just given to them, and never about unassigned ones.
assert.deepEqual(keys(desk({})), []);
assert.deepEqual(keys(desk({ care: { coordinatorId: "c1", coordinatorAssignedAt: ago(30) } })), ["assigned"]);
assert.deepEqual(keys(desk({ care: { coordinatorId: "c1", coordinatorAssignedAt: ago(60 * 24 * 4) } })), []);

// Requests, and only the ones still open and due.
const busy = owner({
  status: "plan-failed",
  care: { coordinatorId: "c1" },
  rides: [{ id: "r1", status: "requested", to: "hotel", address: null, when: "now", requestedAt: ago(3) }, { id: "r2", status: "completed", to: "hotel", address: null, when: "now", requestedAt: ago(90) }],
  appointments: [{ id: "a1", status: "requested", date: today, window: "morning", requestedAt: ago(50) }, { id: "a2", status: "confirmed", date: today, window: "morning" }],
  tasks: [{ id: "t1", status: "open", owner: "desk", title: "Book hotel", due: null, createdAt: ago(9) }, { id: "t2", status: "open", owner: "desk", title: "Later", due: "2999-01-01", createdAt: ago(9) }, { id: "t3", status: "open", owner: "patient", title: "Theirs", due: null, createdAt: ago(9) }],
});
assert.deepEqual(keys(busy).sort(), ["call", "plan-failed", "ride", "task"]);

// A chat a coordinator has taken over keeps counting what the visitor writes after their last reply.
const said = (role: string, minutes: number) => ({ role, ts: ago(minutes) });
assert.equal(chatWaiting({ humanRequestedAt: ago(10), messages: [said("user", 10)] }), 1);
assert.equal(chatWaiting({ handoff: true, humanRequestedAt: ago(10), messages: [said("user", 10), said("coordinator", 8)] }), 0);
assert.equal(chatWaiting({ handoff: true, humanRequestedAt: ago(10), messages: [said("user", 10), said("coordinator", 8), said("user", 5), said("assistant", 5), said("user", 2)] }), 2);
// Handed back to the assistant after a reply: answered, until they ask again.
assert.equal(chatWaiting({ handoff: false, humanRequestedAt: ago(10), messages: [said("user", 10), said("coordinator", 8)] }), 0);
assert.equal(chatWaiting({ handoff: false, humanRequestedAt: ago(1), messages: [said("coordinator", 8), said("user", 1)] }), 1);

// A chat that stopped after leaving a number is work; without one, or once it is a case, it is not.
const chat = { id: "w1", name: "Bilal", phone: "+92 300 0000000", caseReference: null, waiting: 0, handoff: false, updatedAt: ago(40) };
assert.equal(chatNotice(chat, now, "Website chat", "?")?.key, "unfinished:w1");
assert.equal(chatNotice({ ...chat, updatedAt: ago(5) }, now, "Website chat", "?"), null);
assert.equal(chatNotice({ ...chat, phone: null }, now, "Website chat", "?"), null);
assert.equal(chatNotice({ ...chat, caseReference: "KE1" }, now, "Website chat", "?"), null);

assert.equal(waited(ago(0), now), "now");
assert.equal(waited(ago(59), now), "59 min");
assert.equal(waited(ago(125), now), "2 h");
assert.equal(waited(ago(60 * 49), now), "2 d");
assert.equal(waited(null, now), null);

// Urgent before not, and the longest wait first.
const row = (key: string, rank: 0 | 1 | 2, at: string | null) => ({ key, rank, at, icon: "", tone: "sky" as const, title: "", sub: "", href: "" });
assert.deepEqual([row("d", 2, ago(900)), row("b", 0, ago(5)), row("a", 0, ago(50)), row("c", 1, null)].sort(byUrgency).map((item) => item.key), ["a", "b", "c", "d"]);

// ---------------------------------------------------------------- the whole console
const { notifications, badges } = await import("../../src/lib/console.ts");
const { setCare } = await import("../../src/lib/journey.ts");
const patient = (name: string) => ({ name, country: "Kenya", phone: "+254700000000", email: null });
const fullCase = (id: string, patch: object) => ({ _id: id, status: "planned", createdAt: ago(30), updatedAt: ago(30), patient: patient(id), reports: [], locale: "en", statedNeed: null, ...patch });
resetFakeDb({
  cases: [fullCase("KE1", {}), fullCase("KE2", { status: "draft" }), fullCase("KE3", { createdAt: ago(60 * 24 * 40) }), fullCase("KE4", { care: { coordinatorId: "c1" } })],
  conversation_intakes: [{ _id: "tg-1", telegramChatId: 77, fields: { name: "Dilnoza", phone: "+998900000000", country: "Uzbekistan", treatment: null }, complete: false, caseReference: null, updatedAt: ago(45) }],
  leads: [{ _id: "lead-1", name: "Walk-in", phone: "+91", need: "Eyes", status: "new", createdAt: ago(20) }, { _id: "lead-2", name: "Old", phone: null, need: null, status: "contacted", createdAt: ago(20) }],
  crm_messages: [{ _id: "m1", channel: "portal", direction: "inbound", caseReference: "KE4", telegramChatId: null, senderName: "KE4", text: "Hello?", createdAt: ago(4) }],
});
const all = await notifications();
assert.deepEqual(keys(all).sort(), ["draft", "lead", "message", "unassigned", "unassigned-older", "unfinished"]);
assert.equal(new Set(all.map((item) => item.key)).size, all.length, "every key is its own");
assert.match(all.find((item) => item.key === "unfinished:tg-1")!.href, /ch=telegram&c=telegram%3A77/);
const count = await badges();
assert.equal(count.cases, 2, "the menu's badge counts cases nobody owns, whatever their stage");
assert.equal(count.notifications, all.length);

// Giving a case to someone starts their notice; saving the same care form again does not start it over.
await setCare("KE1", { coordinatorId: "c1" }, "coordinator");
const care = () => fakeCollection("cases").find((item) => item._id === "KE1")!.care;
const assignedAt = care().coordinatorAssignedAt;
assert.ok(assignedAt);
await new Promise((done) => setTimeout(done, 5));
await setCare("KE1", { coordinatorId: "c1", room: "12" }, "coordinator");
assert.equal(care().coordinatorAssignedAt, assignedAt);
await setCare("KE1", { coordinatorId: null }, "coordinator");
assert.equal(care().coordinatorAssignedAt, null);

console.log("notices: new, unverified, unfinished, taken-over and assigned work all show, and nothing else pass");
