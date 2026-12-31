import "server-only";
import { getDb } from "./db";
import { audit } from "./audit";

/**
 * Deletes cases for good, with everything that hangs off them: uploaded
 * reports, the case's messages, booked appointments and sign-in codes. A
 * referral goes too, unless it is already on a payout statement (money that
 * has moved stays on the ledger, closed). Leads that became one of these cases
 * are kept and simply unlinked. Patient accounts are not touched: an account
 * is a person, not a case.
 */

export type PurgeCount = {
  cases: number;
  reports: number;
  messages: number;
  appointments: number;
  codes: number;
  referralsDeleted: number;
  referralsKept: number;
  leadsUnlinked: number;
};

/** The words the owner types to delete every case at once. */
export const DELETE_ALL_PHRASE = "DELETE ALL CASES";

export async function purgeCases(target: { references: string[] } | { all: true }, by = "admin"): Promise<PurgeCount> {
  const db = await getDb();
  const cases = db.collection<{ _id: string }>("cases");
  const ids = "all" in target ? (await cases.find({}, { projection: { _id: 1 } }).toArray()).map((row) => row._id) : [...new Set(target.references.filter(Boolean))];
  const empty: PurgeCount = { cases: 0, reports: 0, messages: 0, appointments: 0, codes: 0, referralsDeleted: 0, referralsKept: 0, leadsUnlinked: 0 };
  if (ids.length === 0) return empty;
  const inIds = { $in: ids };

  // Referrals already on a payout (other than a cancelled one) stay, closed; the rest go.
  const referrals = db.collection<{ _id: string; caseReference: string | null; status: string }>("referrals");
  const linked = await referrals.find({ caseReference: inIds }, { projection: { _id: 1 } }).toArray();
  const onPayout = new Set(
    (await db.collection<{ referralIds: string[]; status: string }>("payouts").find({ referralIds: { $in: linked.map((row) => row._id) }, status: { $ne: "cancelled" } }).toArray()).flatMap((payout) => payout.referralIds),
  );
  const keep = linked.filter((row) => onPayout.has(row._id)).map((row) => row._id);
  const drop = linked.filter((row) => !onPayout.has(row._id)).map((row) => row._id);
  // The payout record stays (fees, tax), without the patient's name.
  if (keep.length) await referrals.updateMany({ _id: { $in: keep } }, { $set: { status: "cancelled", caseReference: null, patientName: null } });

  const [removed, reports, messages, appointments, codes, referralsDeleted, leads] = await Promise.all([
    cases.deleteMany({ _id: inIds }),
    db.collection("case_reports").deleteMany({ reference: inIds }),
    db.collection("crm_messages").deleteMany({ caseReference: inIds }),
    db.collection("doctor_appointments").deleteMany({ caseId: inIds }),
    db.collection<{ _id: string }>("case_codes").deleteMany({ _id: inIds }),
    drop.length ? referrals.deleteMany({ _id: { $in: drop } }) : Promise.resolve({ deletedCount: 0 }),
    db.collection("leads").updateMany({ caseReference: inIds }, { $set: { caseReference: null } }),
    // The calls noted before an enquiry became this case; the enquiry itself stays closed.
    db.collection("desk_enquiries").updateMany({ caseReference: inIds }, { $set: { caseReference: null, desk: null } } as never),
  ]);

  const count: PurgeCount = {
    cases: removed.deletedCount,
    reports: reports.deletedCount,
    messages: messages.deletedCount,
    appointments: appointments.deletedCount,
    codes: codes.deletedCount,
    referralsDeleted: referralsDeleted.deletedCount,
    referralsKept: keep.length,
    leadsUnlinked: leads.modifiedCount,
  };
  // One line in the sign-in and actions log: who deleted what (never what was in it).
  await audit({ session: `admin:${by}`.slice(0, 60), method: `action:delete-${"all" in target ? "all-cases" : "case"}`, reference: "all" in target ? `ALL (${count.cases})` : ids.join(","), result: "ok", ip: null });
  return count;
}

/** "3 cases, 5 reports, 12 messages …" for the console's confirmation. */
export function purgeSummary(count: PurgeCount): string {
  const parts: [number, string][] = [
    [count.cases, "case"],
    [count.reports, "report"],
    [count.messages, "message"],
    [count.appointments, "appointment"],
    [count.referralsDeleted, "referral"],
  ];
  const listed = parts.filter(([n]) => n > 0).map(([n, word]) => `${n} ${word}${n === 1 ? "" : "s"}`);
  return listed.length ? `Deleted ${listed.join(", ")}.` : "Nothing to delete.";
}
