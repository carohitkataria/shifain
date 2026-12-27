/**
 * Codes through SalonHub's Twilio account: SMS by Twilio Verify (Twilio makes
 * and checks the code) and WhatsApp through Twilio's WhatsApp sender with the
 * approved authentication template. Twilio is stubbed; the database is the
 * in-memory one.
 */
import assert from "node:assert/strict";

process.env.TWILIO_ACCOUNT_SID = "AC_test";
process.env.TWILIO_API_KEY_SID = "SK_test";
process.env.TWILIO_API_KEY_SECRET = "secret_test";
process.env.TWILIO_VERIFY_SERVICE_SID = "VA_test";

type Call = { url: string; auth: string; form: URLSearchParams };
const calls: Call[] = [];
let reply: (url: string) => { status: number; body: unknown } = () => ({ status: 201, body: { status: "pending" } });
globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
  const url = String(input);
  calls.push({ url, auth: String((init?.headers as Record<string, string>)?.Authorization ?? ""), form: new URLSearchParams(String(init?.body ?? "")) });
  const { status, body } = reply(url);
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}) as typeof fetch;

const { resetFakeDb, fakeCollection } = await import("./fakes/db.mts");
const phones = await import("../../src/lib/phone-codes.ts");
const whatsapp = await import("../../src/lib/whatsapp.ts");
const { sendCaseCode, verifyCaseCode } = await import("../../src/lib/case-codes.ts");

// ---------------------------------------------------------------- SMS by Twilio Verify
resetFakeDb();
const sent = await phones.requestPhoneCode("+91 98123 45678", { signUp: true });
assert.deepEqual(sent, { status: "sent", via: "sms" });
assert.equal(calls.length, 1);
assert.equal(calls[0].url, "https://verify.twilio.com/v2/Services/VA_test/Verifications");
assert.equal(calls[0].form.get("To"), "+919812345678");
assert.equal(calls[0].form.get("Channel"), "sms");
assert.equal(calls[0].auth, `Basic ${Buffer.from("SK_test:secret_test").toString("base64")}`, "SalonHub's API key, not an auth token");
assert.equal((fakeCollection("phone_codes")[0] as { external: string }).external, "twilio-verify");

// A wrong code: Twilio says "pending"; one try used.
reply = () => ({ status: 200, body: { status: "pending" } });
assert.equal(await phones.verifyPhoneCode("+919812345678", "111111", { consume: false }), null);
assert.equal((fakeCollection("phone_codes")[0] as { attempts: number }).attempts, 1);
// Twilio down: no answer, and no try used.
reply = () => ({ status: 503, body: {} });
assert.equal(await phones.verifyPhoneCode("+919812345678", "222222", { consume: false }), null);
assert.equal((fakeCollection("phone_codes")[0] as { attempts: number }).attempts, 1);
// The right code: approved once by Twilio; checked again (sign-up checks twice) without asking Twilio.
reply = (url) => ({ status: 200, body: { status: url.endsWith("VerificationCheck") ? "approved" : "pending" } });
calls.length = 0;
assert.equal(await phones.verifyPhoneCode("+919812345678", "424242", { consume: false }), "919812345678");
assert.equal(calls.length, 1);
assert.equal(calls[0].form.get("Code"), "424242");
assert.equal(await phones.verifyPhoneCode("+919812345678", "424242"), "919812345678");
assert.equal(calls.length, 1, "the second check is local");
assert.equal(fakeCollection("phone_codes").length, 0, "spent");
// Spent or expired at Twilio: 404, a wrong code.
await phones.requestPhoneCode("+91 98123 45679", { signUp: true });
reply = () => ({ status: 404, body: { code: 20404 } });
assert.equal(await phones.verifyPhoneCode("+919812345679", "424242"), null);

// ---------------------------------------------------------------- WhatsApp through Twilio
assert.equal(whatsapp.isWhatsAppConfigured(), false, "no template yet: WhatsApp is not offered");
process.env.META_WA_ACCESS_TOKEN = "meta_test";
process.env.META_WA_PHONE_NUMBER_ID = "123";
assert.equal(whatsapp.isWhatsAppConfigured(), false, "SalonHub's Meta token alone sends nothing of ours");
delete process.env.META_WA_ACCESS_TOKEN;
delete process.env.META_WA_PHONE_NUMBER_ID;
process.env.TWILIO_WHATSAPP_NUMBER = "whatsapp:+1 555 000 1111";
process.env.TWILIO_WHATSAPP_OTP_CONTENT_SID = "HX_test";
assert.equal(whatsapp.isWhatsAppConfigured(), true);

resetFakeDb();
calls.length = 0;
reply = () => ({ status: 201, body: { sid: "SM1", status: "queued" } });
// A number from a country that prefers WhatsApp (no Telegram Gateway here).
const viaWa = await phones.requestPhoneCode("+44 7700 900123", { signUp: true });
assert.deepEqual(viaWa, { status: "sent", via: "whatsapp" });
const message = calls.find((call) => call.url.endsWith("/Messages.json"))!;
assert.equal(message.url, "https://api.twilio.com/2010-04-01/Accounts/AC_test/Messages.json");
assert.equal(message.form.get("From"), "whatsapp:+15550001111");
assert.equal(message.form.get("To"), "whatsapp:+447700900123");
assert.equal(message.form.get("ContentSid"), "HX_test");
const code = JSON.parse(message.form.get("ContentVariables")!)["1"] as string;
assert.match(code, /^\d{6}$/);
assert.equal(await phones.verifyPhoneCode("+447700900123", code), "447700900123", "our own code, checked here");

// ---------------------------------------------------------------- A case code by Verify SMS
delete process.env.TWILIO_WHATSAPP_OTP_CONTENT_SID;
resetFakeDb({ cases: [{ _id: "IN12345", locale: "en", patient: { name: "Ravi", phone: "+91 98123 40000", country: "India", email: null } }] });
calls.length = 0;
reply = () => ({ status: 201, body: { status: "pending" } });
const record = fakeCollection("cases")[0] as never;
assert.deepEqual(await sendCaseCode(record), { status: "sent", via: "sms" });
assert.equal(calls[0].form.get("To"), "+919812340000");
reply = () => ({ status: 200, body: { status: "approved" } });
const opened = await verifyCaseCode("in12345", "135790");
assert.equal(opened?.record._id, "IN12345");
assert.equal(opened?.via, "sms");
assert.equal(fakeCollection("case_codes").length, 0);

console.log("otp senders: Twilio Verify SMS (API key, check once then local), Twilio WhatsApp template, case codes pass");
