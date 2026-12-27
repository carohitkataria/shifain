/**
 * The error log: errors are grouped, nothing private is kept, the owner is
 * emailed once per kind of error (not per occurrence), and logs are JSON.
 */
import assert from "node:assert/strict";
const rules = await import("../../src/lib/error-rules.ts");
const { jsonLine } = await import("../../src/lib/structured-log.ts");
const { resetFakeDb, fakeCollection } = await import("./fakes/db.mts");
const { recordError, recentErrors, clearError } = await import("../../src/lib/error-log.ts");

// Paths lose their query (emails, codes) and long ids.
assert.equal(rules.cleanPath("/en/portal/patient/login?email=a@b.com&code=123456"), "/en/portal/patient/login");
assert.equal(rules.cleanPath("/api/hospitals/0123456789abcdef01234567/google"), "/api/hospitals/:id/google");
assert.equal(rules.cleanPath(null), "/");
// The same error with different numbers is one group; a different place is another.
assert.equal(rules.errorSignature("Timeout after 2500ms on 10.0.0.4", "GET /x"), rules.errorSignature("Timeout after 3100ms on 10.0.0.9", "GET /x"));
assert.notEqual(rules.errorSignature("Timeout", "GET /x"), rules.errorSignature("Timeout", "GET /y"));
// Alerts: first time, then not again for six hours, and never more than 20 a day.
const now = new Date("2026-12-27T12:00:00Z");
assert.equal(rules.shouldAlert(null, now, 0), true);
assert.equal(rules.shouldAlert(new Date("2026-12-27T08:00:00Z"), now, 0), false);
assert.equal(rules.shouldAlert(new Date("2026-12-27T05:59:00Z"), now, 0), true);
assert.equal(rules.shouldAlert(null, now, 20), false);
assert.equal(rules.trimStack("Error: x\n    at a (/app/src/lib/x.ts:1:1)\n    at b (/app/node_modules/next/y.js:2:2)\n    at node:internal/z"), "Error: x\n    at a (/app/src/lib/x.ts:1:1)");

// JSON log lines carry severity, time, scope and the whole stack.
const line = JSON.parse(jsonLine("error", ["[shifain] could not send", new Error("boom")], now));
assert.equal(line.severity, "ERROR");
assert.equal(line.time, "2026-12-27T12:00:00.000Z");
assert.equal(line.scope, "shifain");
assert.equal(line.error, "Error");
assert.match(line.message, /^\[shifain\] could not send Error: boom\n {4}at /);
assert.equal(JSON.parse(jsonLine("warn", ["%d cases", 3], now)).message, "3 cases");

// Recording: grouped and counted; one alert email per group (no mailer here, so none sent, but the claim logic runs).
resetFakeDb({});
await recordError({ error: new Error("Cannot read properties of undefined (reading 'name')"), path: "/en/hospitals/h-x?ref=abc", where: "GET /[locale]/hospitals/[id]", kind: "render" });
await recordError({ error: new Error("Cannot read properties of undefined (reading 'name')"), path: "/ru/hospitals/h-x", where: "GET /[locale]/hospitals/[id]", kind: "render" });
await recordError({ error: Object.assign(new Error("Page crashed"), { digest: "123abc" }), path: "/en", where: "browser page", source: "browser" });
const rows = await recentErrors();
assert.equal(rows.length, 2);
const server = rows.find((row) => row.source === "server")!;
assert.equal(server.count, 2, "the same error twice is one row, counted twice");
assert.equal(server.path, "/ru/hospitals/h-x", "the path, never the query string");
assert.equal(rows.find((row) => row.source === "browser")!.digest, "123abc");
assert.ok(!JSON.stringify(fakeCollection("error_log")).includes("ref=abc"));
await clearError(server._id);
assert.equal((await recentErrors()).length, 1);

// Recording never throws, whatever it is given.
await recordError({ error: undefined });
await recordError({ error: { weird: true } });

console.log("error log: paths cleaned, grouping, alert limits, JSON log lines, recording pass");
