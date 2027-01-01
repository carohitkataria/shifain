import "server-only";
import { getDb, readOr } from "./db";
import { getCase, type PatientCase, type PlanEdit } from "./cases";
import { publishedHospitals, type Hospital } from "./catalogue";
import { addTask, careContext } from "./journey";
import { getSettings } from "./settings";
import { send } from "./mailer";
import { opsEmailHtml, siteBase } from "./ops-links";
import { emptyTrip, latestHospital, packagesFromTrip, tripSummary, type TripChoices } from "./trip-rules";
import { flowOf, type CaseFlow } from "./flow-rules";

/**
 * The patient's trip draft on a case (trip-rules.ts has the rules): read it,
 * save it, and send it to the coordinator. Saving also switches the plan's
 * package lines and the preferences the planner reads (companions, dates, city).
 */

type TripCase = PatientCase & { trip?: TripChoices };

export const tripOf = (record: { trip?: TripChoices | null }): TripChoices => {
  const trip = { ...emptyTrip(), ...(record.trip ?? {}) };
  // "No stay needed" is no longer offered: an older draft reads as arranging their own.
  return (trip.hotel as string) === "none" ? { ...trip, hotel: "self" } : trip;
};

type HospitalCase = Pick<PatientCase, "plan"> & { trip?: TripChoices | null; flow?: CaseFlow | null; care?: { hospitalId?: string | null; updatedAt?: string | null } | null };

/**
 * The hospital the planner starts on: whichever was set last, the patient's
 * trip draft, their choice on My options, the price they accepted, or the one
 * the coordinator put on the case.
 */
export function startHospital(record: HospitalCase): string | null {
  const trip = record.trip ?? null;
  const flow = flowOf(record as never);
  const accepted = flow.accepted ? flow.requests.find((request) => request.id === flow.accepted!.requestId) ?? null : null;
  return latestHospital([
    { id: trip?.hospitalId, at: trip?.savedAt, open: trip?.hospitalOpen },
    { id: flow.choice?.hospitalId, at: flow.choice?.at },
    { id: accepted?.hospitalId, at: flow.accepted?.at },
    { id: record.care?.hospitalId, at: record.care?.updatedAt },
  ]);
}

/** The hospitals the patient may pick: published partners, the plan's specialty first, and always the one the case has. */
export async function hospitalChoices(record: HospitalCase): Promise<Pick<Hospital, "_id" | "name" | "city">[]> {
  const specialty = record.plan?.specialtyCode ?? undefined;
  const current = startHospital(record);
  const [matching, all, own] = await Promise.all([
    specialty ? publishedHospitals({ specialtyCode: specialty, limit: 30 }) : Promise.resolve([]),
    publishedHospitals({ limit: 60 }),
    current ? readOr<Hospital[]>([], (db) => db.collection<Hospital>("hospitals").find({ _id: current, "publication.state": "published" } as never).toArray()) : Promise.resolve([]),
  ]);
  const seen = new Set<string>();
  return [...own, ...matching, ...all]
    .filter((hospital) => (seen.has(hospital._id) ? false : (seen.add(hospital._id), true)))
    .map((hospital) => ({ _id: hospital._id, name: hospital.name, city: hospital.city }));
}

/** Saves the draft; with `sendIt`, also marks it sent and tells the coordinator. */
export async function saveTrip(reference: string, trip: TripChoices, sendIt: boolean, hospitalName: string | null, hospitalCity: string | null): Promise<boolean> {
  const at = new Date().toISOString();
  const db = await getDb();
  const saved: TripChoices = { ...trip, status: sendIt ? "sent" : "draft", savedAt: at, sentAt: sendIt ? at : null };
  const packages = packagesFromTrip(trip);
  const set: Record<string, unknown> = { trip: saved, updatedAt: at, "preferences.companions": trip.companions };
  for (const [service, include] of Object.entries(packages)) set[`preferences.packages.${service}`] = include;
  if (trip.arrivalDate) set["preferences.travel"] = `arriving ${trip.arrivalDate}${trip.returnDate ? `, returning ${trip.returnDate}` : ""}`;
  if (hospitalCity) set["preferences.city"] = hospitalCity;
  const edit: PlanEdit = { at, via: "portal", change: sendIt ? "Trip choices sent to the coordinator" : "Trip choices saved as a draft" };
  const result = await db.collection<TripCase>("cases").updateOne({ _id: reference }, { $set: set, $push: { planEdits: edit } } as never);
  if (result.matchedCount === 0) return false;

  // The plan's package follows, once there is a plan (one still being written picks up the preferences).
  const on = Object.entries(packages).filter(([, include]) => include).map(([service]) => service);
  const off = Object.entries(packages).filter(([, include]) => !include).map(([service]) => service);
  if (on.length) await db.collection<TripCase>("cases").updateOne({ _id: reference, plan: { $ne: null } } as never, { $addToSet: { "plan.suggestedPackage": { $each: on } } } as never);
  if (off.length) await db.collection<TripCase>("cases").updateOne({ _id: reference, plan: { $ne: null } } as never, { $pull: { "plan.suggestedPackage": { $in: off } } } as never);

  if (sendIt) await tellCoordinator(reference, saved, hospitalName).catch((error) => console.error("[shifain] trip hand-off failed", reference, error));
  return true;
}

async function tellCoordinator(reference: string, trip: TripChoices, hospitalName: string | null): Promise<void> {
  const record = await getCase(reference);
  if (!record) return;
  const summary = tripSummary(trip, hospitalName);
  await addTask(reference, { title: "Confirm the patient's trip choices", detail: summary.join(" · "), due: null, owner: "desk", section: "case" }, "portal");
  const [ctx, settings] = await Promise.all([careContext(record), getSettings()]);
  const to = ctx.coordinator?.email || settings.opsEmail || process.env.OPS_EMAIL?.trim() || null;
  if (!to) return;
  const lines = [
    `${record.patient.name} (case ${reference}) sent their trip choices. Please confirm each part with them:`,
    "",
    ...summary,
    "",
    `Open the case: ${siteBase()}/admin/cases?d=case&ref=${encodeURIComponent(reference)}`,
  ];
  await send(to, `Trip choices: case ${reference}`, lines.join("\n"), opsEmailHtml(lines)).catch(() => false);
}
