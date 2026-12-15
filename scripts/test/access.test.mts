/**
 * Who may see what (src/lib/access-rules.ts) and the public chat's limiter.
 * No database, no cookies.
 *
 *   node --experimental-strip-types scripts/test/access.test.mts
 */
import assert from "node:assert/strict";
import {
  earlierReferrer,
  mayOpenFor,
  caseNumber,
  countryCodeFor,
  invitedMember,
  isCaseReference,
  mayViewPlan,
  phonesMatch,
  viewerOf,
  type Identity,
} from "../../src/lib/access-rules.ts";
import { allowHit, trackedKeys } from "../../src/lib/rate-limit.ts";
import type { FamilyMember } from "../../src/lib/journey-rules.ts";

// ---------------------------------------------------------------- A2: a phone tail is not a phone number
assert.equal(phonesMatch("+998 90 123 45 67", "998901234567"), true, "same number, other spacing");
assert.equal(phonesMatch("+998 90 123 45 67", "90 123 45 67"), true, "without the country code");
assert.equal(phonesMatch("+998 90 123 45 67", "234567"), false, "a six-digit tail no longer signs in");
assert.equal(phonesMatch("+998 90 123 45 67", "01234567"), false, "eight digits are not a whole number");
assert.equal(phonesMatch("+998 90 123 45 67", "+7 90 123 45 67"), false, "the same tail behind another country code");
assert.equal(phonesMatch("", ""), false);
assert.equal(phonesMatch(null, "998901234567"), false);

// ---------------------------------------------------------------- A2: case numbers
assert.equal(countryCodeFor("Uzbekistan"), "UZ");
assert.equal(countryCodeFor("uzbekistan"), "UZ");
assert.equal(countryCodeFor("Unknown", "+998 90 123 45 67"), "UZ", "from the phone's country code");
assert.equal(countryCodeFor("Unknown", "+7 701 000 00 00"), "XX", "+7 is two countries: no guess");
assert.equal(countryCodeFor(null, null), "XX");
assert.equal(caseNumber("UZ", () => 0.48213), "UZ48213");
assert.equal(caseNumber("UZ", () => 0), "UZ00000", "always five digits");
assert.equal(caseNumber("uz?", () => 0.5), "XX50000", "a bad prefix is never used");
for (let i = 0; i < 200; i++) assert.match(caseNumber("KZ"), /^KZ\d{5}$/);
assert.equal(isCaseReference("UZ48213"), true);
assert.equal(isCaseReference("SH-ABCD-1234-EFGH-5678"), true, "older references stay valid");
assert.equal(isCaseReference("SH-ABCD-1234-EFGH"), true);
assert.equal(isCaseReference("UZ4821"), false);
assert.equal(isCaseReference("uz48213"), false, "callers upper-case first");

// ---------------------------------------------------------------- A3: family phones
const member = (phone: string, access: FamilyMember["access"]): FamilyMember => ({
  id: "f1",
  name: "Dilnoza",
  relation: "spouse",
  phone,
  email: null,
  travelling: false,
  access,
  passport: "missing",
  addedAt: "2026-10-01T00:00:00.000Z",
});
const record = (family: FamilyMember[]) => ({ patient: { phone: "+998 90 123 45 67", email: "aziz@example.com" }, accountEmail: null, family });
const patientPhone: Identity = { kind: "phone", digits: "998901234567" };
const familyPhone: Identity = { kind: "phone", digits: "998935550011" };

assert.deepEqual(viewerOf(patientPhone, record([])), { role: "patient" });
assert.deepEqual(viewerOf({ kind: "email", email: "Aziz@Example.com" }, record([])), { role: "patient" });
assert.equal(viewerOf(familyPhone, record([member("+998 93 555 00 11", [])])), null, "a family phone alone shows nothing");
assert.equal(invitedMember(familyPhone, record([member("+998 93 555 00 11", [])])), null);
assert.equal(viewerOf(familyPhone, record([member("+998 93 555 00 11", ["reports"])]))?.role, "family", "an invite with access does");
assert.equal(viewerOf({ kind: "phone", digits: "550011" }, record([member("+998 93 555 00 11", ["reports"])])), null, "and only for the whole number");
assert.equal(viewerOf({ kind: "email", email: "" }, { patient: { phone: "", email: "" }, accountEmail: "" }), null, "blank never matches blank");

// ---------------------------------------------------------------- the plan page
const nobody = { viewer: null, team: false, referrer: false, openedHere: false };
assert.equal(mayViewPlan(nobody), false, "a case number alone opens nothing");
assert.equal(mayViewPlan({ ...nobody, openedHere: true }), true, "the browser that opened the case");
assert.equal(mayViewPlan({ ...nobody, team: true }), true);
assert.equal(mayViewPlan({ ...nobody, referrer: true }), true);
assert.equal(mayViewPlan({ ...nobody, viewer: { role: "patient" } }), true);
assert.equal(mayViewPlan({ ...nobody, viewer: { role: "family", member: member("+998935550011", ["calendar"]) } }), false, "family without reports");
assert.equal(mayViewPlan({ ...nobody, viewer: { role: "family", member: member("+998935550011", ["reports"]) } }), true);

// ---------------------------------------------------------------- A4: the 31st turn in ten minutes waits
const key = `test-chat-${Date.now()}`;
const results = Array.from({ length: 31 }, () => allowHit(key, 30, 10 * 60_000));
assert.equal(results.slice(0, 30).every(Boolean), true);
assert.equal(results[30], false, "the 31st turn is refused");
assert.equal(allowHit(`${key}-other`, 30, 10 * 60_000), true, "another conversation is unaffected");

// A caller who changes their chat cookie every time cannot grow the limiter without bound.
const floodStart = Date.now();
for (let i = 0; i < 120_000; i++) allowHit(`flood-${i}`, 30, 10 * 60_000);
assert.ok(trackedKeys() <= 50_000, `the limiter holds ${trackedKeys()} keys`);
assert.ok(Date.now() - floodStart < 5_000, `a flood of new keys stays cheap (${Date.now() - floodStart} ms for 120,000 calls)`);
const after = `after-flood-${Date.now()}`;
const again = Array.from({ length: 31 }, () => allowHit(after, 30, 10 * 60_000));
assert.equal(again[30], false, "limits still hold after a flood");

// A new case for a known phone or email: only that patient, signed in.
{
  const account = { emails: ["dilnoza@example.com"], phones: ["+998 90 123 45 67"] };
  const earlierCase = { emails: [null, "dilnoza@example.com"], phones: ["+998901234567"] };
  assert.equal(mayOpenFor(null, []), true, "details nobody holds: open");
  assert.equal(mayOpenFor(null, [account]), false, "a registered number, not signed in: kept as a draft");
  assert.equal(mayOpenFor({ kind: "email", email: "Dilnoza@Example.com" }, [account, earlierCase]), true, "the owner by email");
  assert.equal(mayOpenFor({ kind: "phone", digits: "998901234567" }, [account, earlierCase]), true, "the owner by phone");
  assert.equal(mayOpenFor({ kind: "phone", digits: "901234567" }, [account]), true, "the number without its country code");
  assert.equal(mayOpenFor({ kind: "email", email: "someone@else.com" }, [account]), false, "signed in as someone else");
  assert.equal(
    mayOpenFor({ kind: "email", email: "dilnoza@example.com" }, [account, { emails: ["other@example.com"], phones: ["+7 912 000 11 22"] }]),
    false,
    "every holder must be the signed-in patient",
  );
}

// The referring doctor, found by phone or email on an earlier case.
{
  const now = Date.parse("2026-12-15T12:00:00Z");
  const day = 86_400_000;
  const at = (daysAgo: number) => new Date(now - daysAgo * day).toISOString();
  const cases = [
    { _id: "UZ10001", patient: { phone: "+998 90 123 45 67", email: null }, referredBy: "partner-b", createdAt: at(10) },
    { _id: "UZ10002", patient: { phone: "+998 90 111 11 11", email: "dilnoza@example.com" }, referredBy: "partner-a", createdAt: at(40) },
    { _id: "UZ10003", patient: { phone: "+998 90 123 45 67", email: null }, referredBy: null, createdAt: at(50) },
    { _id: "UZ10004", patient: { phone: "+998 90 123 45 67", email: null }, referredBy: "web-ai-chat", createdAt: at(60) },
  ];
  const options = { excludeId: "UZ20000", windowDays: 90, ignore: new Set(["web-ai-chat"]), now };
  assert.equal(earlierReferrer({ phone: "+998901234567", email: "dilnoza@example.com" }, cases, options), "partner-a", "the first referral wins, matched by email");
  assert.equal(earlierReferrer({ phone: "901234567", email: null }, cases, options), "partner-b", "matched by phone without the country code");
  assert.equal(earlierReferrer({ phone: "+998901234567", email: null }, cases, { ...options, windowDays: 5 }), null, "outside the attribution window");
  assert.equal(earlierReferrer({ phone: "+79120001122", email: "new@example.com" }, cases, options), null, "nobody referred them");
  assert.equal(earlierReferrer({ phone: "+998901234567", email: null }, cases, { ...options, excludeId: "UZ10001" }), null, "a case never matches itself");
}

console.log("access: phone matching, case numbers, family invites, plan access, the chat limit, known contacts and earlier referrals pass");
