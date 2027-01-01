/**
 * AI health and the "out of credit" email, against the in-memory database and
 * a scripted Gemini, Claude and mail service: a reading that fails in one
 * bundle shows on the console's card in another, the owner is told once per
 * outage (restarts included), and reading resumes by itself. Nothing is sent
 * anywhere.
 */
import assert from "node:assert/strict";
import type * as Providers from "../../src/lib/ai/providers.ts";
const { resetFakeDb, fakeCollection } = await import("./fakes/db.mts");
const { errorText, failureKind, healthState, pauseDuration } = await import("../../src/lib/ai/failure-rules.ts");
const { closeOutage, reportOutage } = await import("../../src/lib/ai/outage-alert.ts");
const { jsonLine } = await import("../../src/lib/structured-log.ts");

const MINUTE = 60_000;
const GEMINI_KEY = "gemini-key-for-tests";
const CLAUDE_KEY = "claude-key-for-tests";
Object.assign(process.env, {
  GEMINI_API_KEY: GEMINI_KEY,
  ANTHROPIC_API_KEY: CLAUDE_KEY,
  GEMINI_BASE_URL: "http://gemini.test",
  ANTHROPIC_BASE_URL: "http://claude.test",
  RESEND_API_KEY: "mail-key-for-tests",
  OPS_EMAIL: "owner@example.com",
});
for (const name of ["ANTHROPIC_AUTH_TOKEN", "GEMINI_CHAT_MODEL", "GEMINI_MODEL", "BASE_URL"]) delete process.env[name];

// ---- what each failure means
const google = (status: number, message: string) => Object.assign(new Error(`[GoogleGenerativeAI Error]: Error fetching from https://x/v1beta/models/gemini-3.5-flash-lite:generateContent: [${status} ] ${message}`), { status });
// The message as production had it: Google's SDK leaves RESOURCE_EXHAUSTED out of the text.
const depleted = google(402, "Your prepayment credits are depleted.");
assert.equal(failureKind(depleted), "credit");
assert.equal(pauseDuration(depleted), 30 * MINUTE, "used-up credit rests half an hour, not a minute and not never");
assert.equal(failureKind(depleted.message), "credit", "from the text alone too");
assert.equal(failureKind(new Error("HTTP 402 RESOURCE_EXHAUSTED: Your prepayment credits are depleted")), "credit");
assert.equal(failureKind(new Error("400 {\"error\":{\"message\":\"Your credit balance is too low to access the Anthropic API.\"}}")), "credit");
assert.equal(failureKind(new Error("402 {\"error\":{\"type\":\"billing_error\"}}")), "credit");
assert.equal(failureKind(google(403, "This API method requires billing to be enabled.")), "credit");
assert.equal(failureKind(google(400, "API key not valid. Please pass a valid API key.")), "key");
assert.equal(failureKind(google(400, "API key expired. Please renew the API key.")), "key");
assert.equal(failureKind(new Error("401 {\"error\":{\"message\":\"invalid x-api-key\"}}")), "key");
assert.equal(pauseDuration(google(403, "Permission denied")), 60 * MINUTE);
// An ordinary rate limit mentions billing too; it passes by itself and is not worth an email.
const limited = google(429, "You exceeded your current quota, please check your plan and billing details. Please retry in 12.3s.");
assert.equal(failureKind(limited), "quota");
assert.equal(pauseDuration(limited), 13_000, "as long as Google asks for");
assert.equal(pauseDuration(google(429, "You exceeded your current quota, please check your plan and billing details.")), 30 * MINUTE);
assert.equal(pauseDuration(google(429, "Too many requests")), MINUTE);
assert.equal(pauseDuration(google(503, "The model is overloaded.")), null);
// What a report says is never taken for the provider's own words, nor shown.
const quoted = new SyntaxError('Unexpected token, "Malika: billing account 402" is not valid JSON');
assert.equal(failureKind(quoted), null);
assert.doesNotMatch(errorText(quoted), /Malika/);
// A key the provider quotes back reaches neither the card nor the log.
const suspended = google(403, `Permission denied: Consumer 'api_key:${GEMINI_KEY}' has been suspended.`);
assert.ok(!errorText(suspended).includes(GEMINI_KEY));
assert.ok(!jsonLine("error", ["[shifain] Gemini failed:", suspended]).includes(GEMINI_KEY));

// ---- the word on the card
const card = { configured: true, pausedUntil: null, lastOkAt: null, lastErrorAt: null, lastErrorKind: null };
assert.equal(healthState(card), "unused");
assert.equal(healthState({ ...card, configured: false }), "off");
assert.equal(healthState({ ...card, lastErrorAt: "2027-01-01T10:00:00Z", lastErrorKind: "credit", pausedUntil: "2027-01-01T10:30:00Z" }), "credit", "an error, not only a pause");
assert.equal(healthState({ ...card, lastErrorAt: "2027-01-01T10:00:00Z", lastErrorKind: "quota", pausedUntil: "2027-01-01T10:01:00Z" }), "paused");
assert.equal(healthState({ ...card, lastErrorAt: "2027-01-01T10:00:00Z" }), "errors");
assert.equal(healthState({ ...card, lastErrorAt: "2027-01-01T10:00:00Z", lastErrorKind: "credit", lastOkAt: "2027-01-01T11:00:00Z" }), "working");

// ---- scripted services
let broke = true;
let mailWorks = true;
const mails: { to: string; subject: string; text: string; html: string }[] = [];
const asked = { gemini: 0, claude: 0 };
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = input instanceof Request ? input.url : String(input);
  if (url.startsWith("https://api.resend.com/")) {
    if (!mailWorks) return reply(500, {});
    mails.push(JSON.parse(String(init?.body)));
    return reply(200, { id: "mail" });
  }
  if (url.startsWith("http://gemini.test/v1beta/models?")) return reply(200, { models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }] });
  if (url.startsWith("http://gemini.test/")) {
    asked.gemini += 1;
    if (broke) return reply(402, { error: { code: 402, message: "Your prepayment credits are depleted.", status: "RESOURCE_EXHAUSTED" } });
    return reply(200, { candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify({ readable: true, title: "Blood test" }) }] }, finishReason: "STOP" }] });
  }
  if (url.startsWith("http://claude.test/")) {
    asked.claude += 1;
    return reply(400, { type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low to access the Anthropic API." } });
  }
  throw new Error(`unexpected request to ${url}`);
}) as typeof fetch;
const logged: string[] = [];
const consoleError = console.error;
console.error = (...args: unknown[]) => void logged.push(args.map((arg) => (arg instanceof Error ? arg.message : String(arg))).join(" "));

// ---- a failed upload, seen from another bundle
resetFakeDb({});
const { readFileForCase } = await import("../../src/lib/ai/case-reader.ts");
// The same file under another URL is a second module instance, as the console's bundle is.
const anotherBundle = "../../src/lib/ai/providers.ts?bundle=console";
const page = (await import(anotherBundle)) as typeof Providers;
const route = await import("../../src/lib/ai/providers.ts");
assert.notEqual(page.providerHealth, route.providerHealth, "two instances, or this proves nothing");

const upload = () => readFileForCase({ fileId: "f1", filename: "Malika Karimova MRI.pdf", mediaType: "application/pdf", body: Buffer.from("%PDF-1.4 Malika Karimova, knee arthritis") }, "English");
assert.equal(healthState(page.providerHealth().gemini), "unused");
assert.equal(await upload(), null, "neither could read it");
await route.alertsSettled();
for (const provider of ["gemini", "claude"] as const) {
  const shown = page.providerHealth()[provider];
  assert.equal(healthState(shown), "credit", `${provider}: the card shows the error`);
  assert.match(shown.lastError!, /credit/);
  assert.ok(shown.pausedUntil);
}
assert.equal(page.available("gemini"), false, "the pause is shared as well");

// ---- one email each, with nothing about the patient, the report or the keys
assert.deepEqual(mails.map((mail) => mail.subject).sort(), ["Claude (Anthropic) is out of credit", "Google Gemini is out of credit"]);
assert.ok(mails.every((mail) => mail.to === "owner@example.com"));
assert.doesNotMatch(JSON.stringify(mails), /Malika|Karimova|MRI|arthritis|key-for-tests/);
assert.doesNotMatch(logged.join("\n"), /key-for-tests/);

// While resting nobody is asked; when the rest is over and it fails again, no second email.
const before = { ...asked };
await upload();
assert.deepEqual(asked, before, "no request while both rest");
const now = Date.now;
Date.now = () => now() + 31 * MINUTE;
await upload();
await route.alertsSettled();
assert.equal(asked.gemini, before.gemini + 1, "tried again after half an hour");
assert.equal(mails.length, 2, "still the same outage");

// A restart forgets the memory, not the outage.
const memory = globalThis as { __shifainAi?: unknown };
delete memory.__shifainAi;
const restartedBundle = "../../src/lib/ai/providers.ts?bundle=restarted";
const restarted = (await import(restartedBundle)) as typeof Providers;
assert.equal(healthState(restarted.providerHealth().gemini), "unused");
restarted.noteError("gemini", "gemini-3.5-flash-lite", depleted);
await restarted.alertsSettled();
assert.equal(mails.length, 2, "a restart does not send it again");

// ---- credit added: the next upload after the rest is read, with nothing restarted
broke = false;
Date.now = () => now() + 62 * MINUTE;
assert.equal((await upload())?.title, "Blood test");
await route.alertsSettled();
assert.equal(healthState(page.providerHealth().gemini), "working");
assert.equal(healthState(page.providerHealth().claude), "credit", "Claude was not asked, and still has none");
const row = (id: string) => fakeCollection("ai_outages").find((item) => item._id === id)!;
assert.equal(row("gemini").open, false);
assert.equal(row("claude").open, true);
Date.now = now;

// ---- a new outage is a new email; flickering is not
const at = (minutes: number) => new Date(now() + minutes * MINUTE);
assert.equal(await reportOutage("gemini", "credit", at(20)), false, "failing again within the hour: wait");
assert.equal(await reportOutage("gemini", "credit", at(90)), true, "still failing later: tell");
assert.equal(await reportOutage("gemini", "key", at(600)), false);
await closeOutage("gemini", at(700));
assert.equal(await reportOutage("gemini", "key", at(800)), true);
assert.equal(mails.at(-1)!.subject, "Google Gemini refuses our key");

// Two requests at once: one email.
await closeOutage("gemini", at(900));
const count = mails.length;
assert.deepEqual((await Promise.all([reportOutage("gemini", "credit", at(1000)), reportOutage("gemini", "credit", at(1000))])).sort(), [false, true]);
assert.equal(mails.length, count + 1);

// An email that could not be sent is tried again at the next failure, and so is one with nobody to send to.
await closeOutage("gemini", at(1100));
mailWorks = false;
assert.equal(await reportOutage("gemini", "credit", at(1200)), false);
mailWorks = true;
delete process.env.OPS_EMAIL;
assert.equal(await reportOutage("gemini", "credit", at(1201)), false);
process.env.OPS_EMAIL = "owner@example.com";
assert.equal(await reportOutage("gemini", "credit", at(1202)), true);

console.error = consoleError;
console.log("AI health: failure kinds, pauses, one state for every bundle, one email per outage, resuming pass");
