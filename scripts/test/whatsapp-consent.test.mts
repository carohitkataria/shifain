/**
 * WhatsApp agreement and STOP, and a person's deletion request, against the
 * in-memory database. Twilio is stubbed.
 */
import assert from "node:assert/strict";

process.env.TWILIO_ACCOUNT_SID = "AC_test";
process.env.TWILIO_API_KEY_SID = "SK_test";
process.env.TWILIO_API_KEY_SECRET = "secret_test";
process.env.TWILIO_WHATSAPP_NUMBER = "+15550001111";
process.env.TWILIO_WHATSAPP_OTP_CONTENT_SID = "HX_test";
process.env.TWILIO_MESSAGING_SERVICE_SID = "MG_test";
process.env.WHATSAPP_INBOUND_KEY = "inbound-key";

const sent: { url: string; to: string }[] = [];
globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
  const form = new URLSearchParams(String(init?.body ?? ""));
  sent.push({ url: String(input), to: form.get("To") ?? "" });
  return new Response(JSON.stringify({ sid: "SM1", status: "queued" }), { status: 201 });
}) as typeof fetch;

const { resetFakeDb, fakeCollection } = await import("./fakes/db.mts");
const { isStartReply, isStopReply } = await import("../../src/lib/whatsapp-keywords.ts");
const consent = await import("../../src/lib/whatsapp-consent.ts");
const phones = await import("../../src/lib/phone-codes.ts");
const { POST: inbound } = await import("../../src/app/api/whatsapp/inbound/route.ts");
const { erasePerson, erasureSummary } = await import("../../src/lib/person-erase.ts");
const { NextRequest } = await import("next/server");

// Only a whole-message STOP counts, in the languages the site speaks.
for (const word of ["STOP", " stop. ", "Stop!", "СТОП", "unsubscribe", "To'xtat"]) assert.ok(isStopReply(word), word);
for (const text of ["please don't stop", "stopping by", "", "STOP sending reports"]) assert.ok(!isStopReply(text), text);
assert.ok(isStartReply("START") && !isStartReply("start my plan"));

// A ticked box is kept with its date, wording and version, under a hash, never the number.
resetFakeDb({});
assert.ok(consent.tickedWhatsApp("yes") && !consent.tickedWhatsApp(null) && !consent.tickedWhatsApp("no"));
assert.equal(await consent.recordWhatsAppConsent("+44 7700 900123", "quote-form", "en"), true);
const [row] = fakeCollection("whatsapp_consents");
assert.equal(row.status, "agreed");
assert.equal(row.version, consent.WHATSAPP_CONSENT_VERSION);
assert.equal(row.wording, consent.WHATSAPP_CONSENT_WORDING);
assert.ok(!Number.isNaN(Date.parse(String(row.agreedAt))));
assert.ok(!JSON.stringify(row).includes("7700900123"), "the number itself is not stored");
// The same form saved again keeps the first tick.
const first = row.agreedAt;
await consent.recordWhatsAppConsent("+447700900123", "quote-form");
assert.equal(fakeCollection("whatsapp_consents")[0].agreedAt, first);
assert.equal((fakeCollection("whatsapp_consents")[0].history as unknown[]).length, 1);

// STOP: no WhatsApp message goes again; the code falls back to SMS.
await consent.stopWhatsApp("+447700900123", "staff");
assert.equal(await consent.whatsAppStopped("447700900123"), true);
const { sendWhatsAppCode } = await import("../../src/lib/whatsapp.ts");
sent.length = 0;
assert.equal(await sendWhatsAppCode("447700900123", "123456"), false);
assert.equal(sent.length, 0, "nothing was sent on WhatsApp");
const request = await phones.requestPhoneCode("+447700900123", { signUp: true });
assert.deepEqual(request, { status: "sent", via: "sms" });
assert.ok(sent.every((call) => !call.to.startsWith("whatsapp:")), "the code went by SMS");
// A number that never said STOP still gets WhatsApp first (a UK number prefers it).
sent.length = 0;
assert.equal(await sendWhatsAppCode("447700900999", "123456"), true);
assert.equal(sent[0].to, "whatsapp:+447700900999");

// The inbound webhook: STOP and START from WhatsApp, only with the key.
const post = (key: string, from: string, body: string) =>
  inbound(new NextRequest(`https://shifain.com/api/whatsapp/inbound?key=${key}`, { method: "POST", body: new URLSearchParams({ From: `whatsapp:${from}`, Body: body }) }));
assert.equal((await post("wrong", "+998901234567", "STOP")).status, 401);
assert.equal(await consent.whatsAppStopped("998901234567"), false);
const stop = await post("inbound-key", "+998901234567", "STOP");
assert.equal(stop.status, 200);
assert.match(await stop.text(), /not get WhatsApp messages from Shifain/);
assert.equal(await consent.whatsAppStopped("+998 90 123 45 67"), true);
assert.equal((await consent.whatsAppConsent("998901234567"))?.stoppedVia, "whatsapp-reply");
await post("inbound-key", "+998901234567", "Hello, about my plan");
assert.equal(await consent.whatsAppStopped("998901234567"), true, "an ordinary message changes nothing");
await post("inbound-key", "+998901234567", "START");
assert.equal(await consent.whatsAppStopped("998901234567"), false);

// A deletion request: everything that names the person goes; payout records stay without the name.
resetFakeDb({
  cases: [
    { _id: "IN1", patient: { name: "Asha", phone: "+91 98100 12345", email: "asha@example.com" } },
    { _id: "IN2", patient: { name: "Other", phone: "+91 98100 99999", email: null } },
  ],
  case_reports: [{ _id: "r1", reference: "IN1" }],
  crm_messages: [{ _id: "m1", caseReference: "IN1" }, { _id: "m2", telegramChatId: 77, caseReference: null }, { _id: "m3", caseReference: "IN2" }],
  referrals: [{ _id: "ref1", caseReference: "IN1", status: "treated", patientName: "Asha" }],
  payouts: [{ _id: "p1", referralIds: ["ref1"], status: "paid" }],
  patient_accounts: [{ _id: "asha@example.com", email: "asha@example.com", dial: "+91", phone: "98100 12345" }, { _id: "other@example.com", email: "other@example.com", dial: "+91", phone: "98100 99999" }],
  signin_codes: [{ _id: "asha@example.com" }],
  leads: [{ _id: "L1", phone: "9810012345", email: null }, { _id: "L2", phone: "+91 98100 99999", email: null }],
  desk_enquiries: [{ _id: "lead:L1" }, { _id: "lead:L2" }, { _id: "telegram:77" }],
  telegram_contacts: [{ _id: "t1", phone: "+919810012345", telegramUserId: 5, telegramChatId: 77 }],
  conversation_intakes: [{ _id: "intake-5", telegramUserId: 5 }],
  intake_files: [{ _id: "f1", telegramUserId: 5 }],
  web_intakes: [{ _id: "sess-1", fields: { phone: "+91 98100 12345", email: null } }, { _id: "sess-2", fields: { phone: "+998 90 000 00 00" } }],
  web_intake_files: [{ _id: "wf1", sessionId: "sess-1" }],
  partner_applications: [{ _id: "app1", email: "asha@example.com", phone: null }],
});
assert.equal(await erasePerson({}), null, "nothing to look for, nothing deleted");
const count = await erasePerson({ phone: "+91 98100 12345", email: "Asha@Example.com" }, "Rohit");
assert.deepEqual(count, { cases: 1, reports: 1, messages: 1, accounts: 1, leads: 1, chats: 1, telegram: 1, applications: 1, whatsappStopped: true });
assert.deepEqual(fakeCollection("cases").map((row) => row._id), ["IN2"]);
assert.deepEqual(fakeCollection("patient_accounts").map((row) => row._id), ["other@example.com"]);
assert.deepEqual(fakeCollection("signin_codes"), []);
assert.deepEqual(fakeCollection("leads").map((row) => row._id), ["L2"]);
assert.deepEqual(fakeCollection("desk_enquiries").map((row) => row._id), ["lead:L2"]);
assert.deepEqual(fakeCollection("crm_messages").map((row) => row._id), ["m3"]);
assert.deepEqual(fakeCollection("telegram_contacts"), []);
assert.deepEqual(fakeCollection("conversation_intakes"), []);
assert.deepEqual(fakeCollection("intake_files"), []);
assert.deepEqual(fakeCollection("web_intakes").map((row) => row._id), ["sess-2"]);
assert.deepEqual(fakeCollection("web_intake_files"), []);
assert.deepEqual(fakeCollection("partner_applications"), []);
assert.deepEqual(fakeCollection("referrals"), [{ _id: "ref1", caseReference: null, status: "cancelled", patientName: null }], "the payout record stays, without the name");
assert.equal(await consent.whatsAppStopped("919810012345"), true, "WhatsApp stays stopped for the number");
const log = fakeCollection("audit_log").find((row) => row.method === "action:delete-person");
assert.ok(log && !JSON.stringify(log).includes("12345") && !JSON.stringify(log).includes("asha"), "the log says a deletion was done, not whose");
assert.match(erasureSummary(count), /^Deleted 1 case, 1 report, 1 message, 1 patient account, 1 lead, 1 website chat, 1 Telegram contact, 1 partner application\. WhatsApp is stopped/);

console.log("whatsapp consent: STOP words, kept agreement, STOP blocks WhatsApp (code by SMS), inbound STOP/START, deletion request pass");
