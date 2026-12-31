/**
 * The desk's queue: what each patient needs next and by when (queue-rules.ts),
 * what the owner and a coordinator each see, who gets a case two people press
 * for at once, and what the queue does by itself (queue-clock.ts).
 */
import assert from "node:assert/strict";
const { resetFakeDb, fakeCollection } = await import("./fakes/db.mts");
const rules = await import("../../src/lib/queue-rules.ts");
const { workingDue, nextTry, caseSteps, enquiryStep, shortName, clock, takeStep, inQueueView } = rules;

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

// ---------------------------------------------------------------- the clock: 9:00 to 20:00 in India
assert.equal(workingDue("2026-12-30T06:00:00.000Z", 30), "2026-12-30T06:30:00.000Z", "11:30 in India: half an hour later");
assert.equal(workingDue("2026-12-30T14:20:00.000Z", 30), "2026-12-31T03:50:00.000Z", "19:50: ten minutes today, twenty tomorrow");
assert.equal(workingDue("2026-12-30T20:00:00.000Z", 30), "2026-12-31T04:00:00.000Z", "in the night: from nine in the morning");
assert.equal(workingDue("2026-12-30T00:00:00.000Z", 120), "2026-12-30T05:30:00.000Z", "before opening: the same morning");
assert.equal(nextTry(Date.parse("2026-12-30T12:00:00.000Z")), "2026-12-31T04:30:00.000Z", "tomorrow at ten in India");
assert.equal(nextTry(Date.parse("2026-12-30T19:00:00.000Z")), "2026-12-31T04:30:00.000Z", "half past midnight in India: that same morning");
assert.equal(clock("2026-12-30T06:30:00.000Z", Date.parse("2026-12-30T06:00:00.000Z")), "in 30 min");
assert.equal(clock("2026-12-30T04:00:00.000Z", Date.parse("2026-12-30T06:00:00.000Z")), "2 h late");

// ---------------------------------------------------------------- one case, step by step
const NOW = Date.parse("2026-12-30T08:00:00.000Z");
const ago = (minutes: number, now = NOW) => new Date(now - minutes * 60_000).toISOString();
const DAY = 24 * 60;
const patient = { name: "Amina Otieno", phone: "+254700000001", country: "Kenya", email: null };
const base = (patch: Any = {}): Any => ({ _id: "KE1", status: "planned", createdAt: ago(600), updatedAt: ago(60), patient, reports: [], locale: "en", statedNeed: "Knee", plan: { itinerary: [], suggestedPackage: [], missingReports: [] }, care: { coordinatorId: "c1", coordinatorAssignedAt: ago(30) }, ...patch });
const steps = (record: Any, more: Any = {}) => caseSteps(record, { now: NOW, today: "2026-12-30", notices: [], unread: null, ...more });
const spoke = { contacts: [{ at: ago(20), by: "M", way: "phone", reached: true, language: null, bestTime: null, note: null }], nextCallAt: null };
const missed = (minutes: number) => ({ ...spoke.contacts[0], at: ago(minutes), reached: false });

const first = steps(base())[0];
assert.deepEqual([first.key, first.turn, first.due], ["call", "us", workingDue(ago(30), 120)], "taken: the first call, two hours");
assert.equal(steps(base({ desk: { contacts: [missed(90), missed(20)], nextCallAt: ago(-60) } }))[0].label, "Call again, 2 tries so far");
assert.ok(!steps(base({ desk: spoke })).some((step: Any) => step.key === "call"), "spoken to: no first call");
assert.ok(!steps(base({ care: { coordinatorId: "c1" } })).some((step: Any) => step.key === "call"), "a case held since before calls were noted is not asked for one");

// Waiting on the patient is not our work until three quiet days, or the time agreed with them.
assert.deepEqual(steps(base({ desk: spoke })).map((step: Any) => [step.key, step.turn]), [["choose", "patient"]]);
const quiet = steps(base({ updatedAt: ago(5 * DAY), desk: { contacts: [{ ...spoke.contacts[0], at: ago(4 * DAY) }], nextCallAt: null } }))[0];
assert.deepEqual([quiet.key, quiet.turn, quiet.icon], ["choose", "us", "phone"]);
assert.equal(steps(base({ updatedAt: ago(5 * DAY), desk: { ...spoke, nextCallAt: ago(-DAY) } }))[0].turn, "patient", "an agreed call comes before the rule");

// The hospital part: check, send, wait, chase.
const request = (patch: Any = {}) => ({ id: "r1", hospitalId: "h1", hospitalName: "Medanta", createdAt: ago(300), sentAt: null, reply: null, ...patch });
const flow = (requests: Any[], more: Any = {}) => ({ choice: { hospitalId: "h1", at: ago(300) }, requests, accepted: null, hold: null, ...more });
const chosen = (requests: Any[], more: Any = {}) => steps(base({ desk: spoke, flow: flow(requests), ...more }))[0];
assert.equal(chosen([request()]).key, "check-file");
assert.equal(chosen([request()], { caseFile: { checkedAt: ago(10) } }).key, "send-file");
assert.deepEqual([chosen([request({ sentAt: ago(100) })], { caseFile: { checkedAt: ago(200) } })].map((step) => [step.key, step.turn]), [["chase", "hospital"]]);
const late = chosen([request({ sentAt: ago(3 * DAY) })], { caseFile: { checkedAt: ago(4 * DAY) } });
assert.deepEqual([late.key, late.turn], ["chase", "us"], "48 hours without a reply: we chase it");
assert.match(late.label, /Chase Medanta/);

// A plan the planner could not write, and urgent signs, are ours.
assert.equal(steps(base({ status: "plan-failed", plan: null, desk: spoke }))[0].key, "plan");
const urgent = steps(base({ plan: { ...base().plan, redFlag: { present: true } } }))[0];
assert.deepEqual([urgent.key, urgent.urgent], ["call", true]);
assert.deepEqual(steps(base({ status: "closed" })), []);
assert.equal(steps(base({ desk: spoke }), { unread: { since: ago(5), text: "Hello?" } })[0].key, "reply", "an unanswered message comes before a wait");

// Enquiries end in a case or are closed.
const enquiry = { waiting: 0, since: ago(50), phone: "+91", takenAt: ago(10), desk: null };
assert.equal(enquiryStep({ ...enquiry, waiting: 1 }).key, "reply");
assert.equal(enquiryStep(enquiry).key, "call");
assert.equal(enquiryStep({ ...enquiry, phone: null }).key, "open-case");

assert.equal(shortName("Amina Otieno"), "Amina O.");
assert.equal(shortName("+254 700 000001"), "A patient", "a number in place of a name is not shown");
assert.equal(shortName(""), "A patient");
assert.equal(takeStep(base()).key, "take");

// ---------------------------------------------------------------- who sees what, over a made-up database
const { queueFor, takeCase, releaseCase, logCaseContact, freeCase, noticesFor, takeLine } = await import("../../src/lib/queue.ts");
const { enquiries, takeEnquiry, closeEnquiry, assignEnquiry } = await import("../../src/lib/enquiries.ts");
const { chatHandle } = await import("../../src/lib/ops-links.ts");
const real = Date.now();
const back = (minutes: number) => ago(minutes, real);
const owner: Any = { kind: "admin", name: "" };
const desk = (id: string): Any => ({ kind: "coordinator", name: id, user: { _id: id } });
const row = (id: string, patch: Any = {}) => base({ _id: id, createdAt: back(10), updatedAt: back(10), care: undefined, patient: { ...patient, name: `${id} Secretname` }, ...patch });
const seed = () =>
  resetFakeDb({
    cases: [
      row("FREE1"),
      row("MINE1", { care: { coordinatorId: "c1", coordinatorAssignedAt: back(5) } }),
      row("THEIRS", { care: { coordinatorId: "c2", coordinatorAssignedAt: back(5) } }),
      row("DRAFTYES", { status: "draft", consentAt: back(90), updatedAt: back(60), createdAt: back(90) }),
      row("DRAFTNO", { status: "draft", updatedAt: back(60), createdAt: back(90) }),
      row("TYPING", { status: "draft", consentAt: back(5), updatedAt: back(2) }),
      row("OLD", { createdAt: back(40 * DAY), updatedAt: back(40 * DAY) }),
    ],
    web_intakes: [{ _id: "secret-session-key-1", sessionId: "secret-session-key-1", fields: { name: "Bilal Khan", phone: "+923001234567", country: "Pakistan", treatment: "Heart" }, messages: [{ role: "user", content: "A person please", ts: back(6) }], uploads: [], complete: false, caseReference: null, humanRequestedAt: back(6), createdAt: back(9), updatedAt: back(6) }],
    leads: [{ _id: "lead-1", name: "Walk In", phone: "+911234567890", country: "India", need: "Eyes", status: "new", email: null, caseReference: null, createdAt: back(20) }],
    partner_users: [{ _id: "c1", role: "coordinator", name: "Malika", status: "active" }, { _id: "c2", role: "coordinator", name: "Dilnoza", status: "active" }],
  });
seed();
const ids = (rows: Any[]) => rows.map((item) => item.id).sort();
const web = `web:${chatHandle("secret-session-key-1")}`;
const all = await queueFor(owner);
assert.deepEqual(ids(all), ["DRAFTNO", "DRAFTYES", "FREE1", "MINE1", "OLD", "THEIRS", "lead:lead-1", web].sort());
assert.equal(new Set(all.map((item: Any) => item.key)).size, all.length, "one line per person");
assert.ok(all.find((item: Any) => item.id === "OLD")!.old && !inQueueView(all.find((item: Any) => item.id === "OLD")!, "now"), "a backlog stays out of today");

const seen = await queueFor(desk("c1"));
assert.deepEqual(ids(seen), ["DRAFTYES", "FREE1", "MINE1", "OLD", "lead:lead-1", web].sort(), "their own and what is free; a form without consent is not offered");
const free = seen.filter((item: Any) => !item.ownerId);
assert.doesNotMatch(JSON.stringify(free), /Secretname|254700|923001|Khan|1234567890/, "before taking: no full name and no number");
assert.doesNotMatch(JSON.stringify([...all, ...seen]), /secret-session-key/, "a chat's session key is never in a link");
assert.equal(seen.find((item: Any) => item.id === "MINE1")!.phone, patient.phone);
assert.equal(await freeCase("THEIRS"), null);
assert.equal(await freeCase("DRAFTNO"), null);
assert.doesNotMatch(JSON.stringify(await freeCase("free1")), /Secretname|254700/);
assert.ok((await noticesFor(desk("c1"))).some((item: Any) => item.key === "take:case:FREE1"));
assert.ok(!(await noticesFor(desk("c1"))).some((item: Any) => /THEIRS|DRAFTNO/.test(item.key)));

// Two coordinators press at once: one has it.
const both = await Promise.all([takeCase("FREE1", { id: "c1", name: "Malika" }), takeCase("FREE1", { id: "c2", name: "Dilnoza" })]);
assert.equal(both.filter(Boolean).length, 1);
assert.equal(await takeCase("DRAFTNO", { id: "c1", name: "Malika" }), false, "a form without consent is not taken");
assert.equal(await takeCase("THEIRS", { id: "c1", name: "Malika" }), false);
const chat = await Promise.all([takeEnquiry(web, "c1"), takeEnquiry(web, "c2")]);
assert.equal(chat.filter(Boolean).length, 1);

// Given back with a reason the patient cannot read.
const holder = fakeCollection("cases").find((item: Any) => item._id === "FREE1")!.care.coordinatorId;
assert.equal(await releaseCase("FREE1", { id: "someone-else", name: "X" }, "no"), false);
assert.equal(await releaseCase("FREE1", { id: holder, name: "X" }, "Speaks only Uzbek"), true);
const given: Any = fakeCollection("cases").find((item: Any) => item._id === "FREE1");
assert.equal(given.care.coordinatorId, null);
assert.equal(given.desk.handover.note, "Speaks only Uzbek");
assert.doesNotMatch(JSON.stringify(given.planEdits), /Uzbek/, "the patient's history does not say why");

await logCaseContact("MINE1", { at: back(1), by: "Malika", way: "phone", reached: true, language: "Swahili", bestTime: null, note: null }, null);
assert.equal((fakeCollection("cases").find((item: Any) => item._id === "MINE1") as Any).desk.contacts[0].language, "Swahili");

// Closed until they write again.
await assignEnquiry("lead:lead-1", null);
await closeEnquiry(web, "Only a question");
const chatRow = async () => (await enquiries()).find((item: Any) => item.key === web)!;
assert.equal((await chatRow()).label, null);
Object.assign(fakeCollection("web_intakes")[0], { updatedAt: new Date(Date.now() + 1000).toISOString() });
assert.ok((await chatRow()).label, "they wrote again");

// A message on Telegram from someone whose case nobody holds: taking it takes the case.
const wrote = (chatId: number, caseReference: string) => ({ _id: `m${chatId}`, channel: "telegram", direction: "inbound", senderName: "Bek Aliyev", text: "Hello", status: "received", telegramChatId: chatId, caseReference, metadata: {}, createdAt: back(5) });
const linked = () => resetFakeDb({ cases: [row("T1"), row("T2", { status: "closed" }), row("T3", { care: { coordinatorId: "c2" } })], crm_messages: [wrote(501, "T1"), wrote(502, "T2"), wrote(503, "T3")] });
const message = async (chatId: number) => (await enquiries()).find((item: Any) => item.key === `telegram:${chatId}`)!;
const c1 = { id: "c1", name: "Malika" };
const c2 = { id: "c2", name: "Dilnoza" };
linked();
assert.ok((await queueFor(desk("c1"))).some((item: Any) => item.id === "telegram:501" && !item.ownerId), "offered in the queue");
const race = await Promise.all([takeLine(await message(501), c1), takeLine(await message(501), c2)]);
assert.equal(race.filter(Boolean).length, 1, "one has it");
const winner = race[0] ? "c1" : "c2";
assert.equal((fakeCollection("cases").find((item: Any) => item._id === "T1") as Any).care.coordinatorId, winner);
assert.equal((await queueFor(desk(winner))).filter((item: Any) => ["T1", "telegram:501"].includes(item.id) && item.ownerId === winner).length, 2, "the case and the message are both theirs");
assert.equal(await takeLine(await message(502), c1), true, "a closed case does not block the answer");
assert.equal((await message(502)).hold!.coordinatorId, "c1");
assert.equal(await takeLine(await message(503), c1), false, "someone else's case stays theirs");

// ---------------------------------------------------------------- what it does by itself
const { runQueueClock } = await import("../../src/lib/queue-clock.ts");
const noon = Date.parse("2026-12-30T07:00:00.000Z");
const then = (minutes: number) => ago(minutes, noon);
const waiting = () =>
  resetFakeDb({
    cases: [
      row("U1", { createdAt: then(60) }),
      row("U2", { createdAt: then(10) }),
      row("L1", { createdAt: then(300), care: { coordinatorId: "c1", coordinatorAssignedAt: then(180) } }),
      row("L2", { createdAt: then(300), care: { coordinatorId: "c1", coordinatorAssignedAt: then(180) }, desk: { contacts: [missed(1)] } }),
      row("ANCIENT", { createdAt: then(60 * DAY) }),
    ],
  });
waiting();
assert.deepEqual(await runQueueClock(Date.parse("2026-12-30T20:00:00.000Z")), { untaken: 0, late: 0, reminded: 0 }, "nothing at night");
assert.deepEqual(await runQueueClock(noon), { untaken: 1, late: 1, reminded: 0 }, "one untaken, one uncalled; the old backlog stays quiet");
assert.deepEqual(await runQueueClock(noon), { untaken: 0, late: 0, reminded: 0 }, "said once");

// Two reminders at most, a day apart, never after a call, and every link still works.
process.env.RESEND_API_KEY = "test";
process.env.MAIL_FROM = "Shifain <test@example.com>";
const sent: string[] = [];
globalThis.fetch = (async (_url: unknown, init: { body?: string }) => {
  sent.push(String(init?.body ?? ""));
  return new Response(JSON.stringify({ id: "x" }), { status: 200, headers: { "content-type": "application/json" } });
}) as never;
const { isMailConfigured } = await import("../../src/lib/mailer.ts");
if (isMailConfigured()) {
  const half = (id: string, patch: Any = {}) => row(id, { status: "draft", consentAt: then(200), createdAt: then(200), updatedAt: then(90), intake: { resume: null }, patient: { ...patient, email: "amina@example.com" }, ...patch });
  resetFakeDb({ cases: [half("D1"), half("D2", { consentAt: null }), half("D3", { desk: spoke }), half("D4", { updatedAt: then(20) })] });
  assert.equal((await runQueueClock(noon)).reminded, 1, "agreed, stopped an hour ago, not spoken to");
  assert.equal((await runQueueClock(noon + 60 * 60_000)).reminded, 1, "only the one that has now stopped for an hour");
  const day = noon + 25 * 60 * 60_000;
  await runQueueClock(day);
  await runQueueClock(day + 26 * 60 * 60_000);
  assert.equal((fakeCollection("cases")[0] as Any).desk.reminders.length, 2, "two, then no more");
  const { draftForToken } = await import("../../src/lib/intake-flow.ts");
  const tokens = [...new Set(sent.join(" ").match(/resume\?token=([\w-]+)/g) ?? [])].map((item) => item.split("=")[1]);
  assert.ok(tokens.length >= 2);
  assert.equal((await draftForToken(tokens[0]))?._id, "D1", "the first link still opens the form");
} else assert.fail("mail should be configured for this test");

console.log("queue: clocks, next steps, who sees what, one taker, hand back, enquiries and reminders pass");
