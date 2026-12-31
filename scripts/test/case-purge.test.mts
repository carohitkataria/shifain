/**
 * Deleting cases for good, against the in-memory database: everything that
 * hangs off a case goes with it, money already on a payout stays (closed),
 * leads are unlinked, accounts and other cases are untouched.
 */
import assert from "node:assert/strict";
const { resetFakeDb, fakeCollection } = await import("./fakes/db.mts");
const { purgeCases, purgeSummary, DELETE_ALL_PHRASE } = await import("../../src/lib/case-purge.ts");

function seed() {
  resetFakeDb({
    cases: [{ _id: "SHF-1" }, { _id: "SHF-2" }, { _id: "SHF-3" }],
    case_reports: [{ _id: "r1", reference: "SHF-1" }, { _id: "r2", reference: "SHF-1" }, { _id: "r3", reference: "SHF-3" }],
    crm_messages: [{ _id: "m1", caseReference: "SHF-1" }, { _id: "m2", caseReference: "SHF-2" }, { _id: "m3", caseReference: null }],
    doctor_appointments: [{ _id: "a1", caseId: "SHF-1" }, { _id: "a2", caseId: "SHF-3" }],
    case_codes: [{ _id: "SHF-1" }],
    referrals: [{ _id: "ref-SHF-1", caseReference: "SHF-1", status: "new" }, { _id: "ref-SHF-2", caseReference: "SHF-2", status: "treated" }],
    payouts: [{ _id: "p1", referralIds: ["ref-SHF-2"], status: "paid" }],
    leads: [{ _id: "l1", caseReference: "SHF-1" }, { _id: "l2", caseReference: null }],
    patient_accounts: [{ _id: "asha@example.com" }],
  });
}

// One case: its reports, messages, appointments, code and unpaid referral go; the others stay.
seed();
const one = await purgeCases({ references: ["SHF-1"] }, "Rohit");
assert.deepEqual(one, { cases: 1, reports: 2, messages: 1, appointments: 1, codes: 1, referralsDeleted: 1, referralsKept: 0, leadsUnlinked: 1 });
assert.deepEqual(fakeCollection("cases").map((row) => row._id), ["SHF-2", "SHF-3"]);
assert.deepEqual(fakeCollection("case_reports").map((row) => row._id), ["r3"]);
assert.deepEqual(fakeCollection("leads").find((row) => row._id === "l1"), { _id: "l1", caseReference: null }, "the lead stays, unlinked");
assert.equal(fakeCollection("patient_accounts").length, 1, "accounts are people, not cases");
assert.equal(purgeSummary(one), "Deleted 1 case, 2 reports, 1 message, 1 appointment, 1 referral.");
const logged = fakeCollection("audit_log").at(-1) as { method: string; reference: string; session: string };
assert.equal(logged.method, "action:delete-case");
assert.equal(logged.reference, "SHF-1");
assert.equal(logged.session, "admin:Rohit");

// Every case: a referral already paid out stays on the ledger, cancelled and unlinked.
seed();
const all = await purgeCases({ all: true });
assert.equal(all.cases, 3);
assert.equal(all.referralsDeleted, 1);
assert.equal(all.referralsKept, 1);
assert.equal(fakeCollection("cases").length, 0);
assert.equal(fakeCollection("case_reports").length, 0);
assert.deepEqual(fakeCollection("crm_messages").map((row) => row._id), ["m3"], "messages not tied to a case stay");
assert.deepEqual(fakeCollection("referrals"), [{ _id: "ref-SHF-2", caseReference: null, status: "cancelled", patientName: null }]);
assert.equal(fakeCollection("payouts").length, 1, "payout statements are never touched");
assert.equal((fakeCollection("audit_log").at(-1) as { reference: string }).reference, "ALL (3)");

// Nothing to do: nothing happens.
seed();
assert.equal((await purgeCases({ references: [] })).cases, 0);
assert.equal(fakeCollection("cases").length, 3);
assert.equal(DELETE_ALL_PHRASE, "DELETE ALL CASES");

console.log("case purge: one case with its records, all cases, paid referrals kept, leads unlinked pass");
