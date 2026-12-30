import "server-only";
import { getDb, readOr } from "./db";
import type { PatientCase } from "./cases";
import type { JourneyCase } from "./journey";
import { notifyOps } from "./mailer";
import { siteBase } from "./ops-links";
import { getSettings } from "./settings";
import { tellCoordinators } from "./team-alerts";
import { CONTACT_WITHIN_MIN, DESK_CLOSES, DESK_OPENS, MAX_REMINDERS, TAKE_WITHIN_MIN, reachedAt, workingDue } from "./queue-rules";

/**
 * What the queue does by itself, every few minutes: says so once when nobody
 * has taken a case or a first call is late, and emails a patient who stopped
 * halfway, twice at most. Everything it did is marked on the case first, so a
 * restart or a second server repeats nothing. Messages name no patient.
 */

const HOUR = 3_600_000;
const FIRST_REMINDER = HOUR;
const SECOND_REMINDER = 24 * HOUR;
const RECENT = 14 * 24 * HOUR;

const iso = (time: number) => new Date(time).toISOString();
const deskOpen = (now: number) => {
  const hour = new Date(now + 5.5 * HOUR).getUTCHours();
  return hour >= DESK_OPENS && hour < DESK_CLOSES;
};

/** Marks a case once; false when it was marked before. */
async function mark(reference: string, field: "untakenToldAt" | "lateToldAt", now: number): Promise<boolean> {
  const result = await (await getDb()).collection<JourneyCase>("cases").updateOne({ _id: reference, [`desk.${field}`]: null } as never, { $set: { [`desk.${field}`]: iso(now) } } as never);
  return result.modifiedCount === 1;
}

export async function runQueueClock(now = Date.now()): Promise<{ untaken: number; late: number; reminded: number }> {
  const done = { untaken: 0, late: 0, reminded: 0 };
  if (!deskOpen(now)) return done;
  const [{ opsEmail }, live, drafts] = await Promise.all([
    getSettings(),
    // Only what is new: switching this on sends nothing about an old backlog.
    readOr<JourneyCase[]>([], (db) => db.collection<JourneyCase>("cases").find({ status: { $nin: ["draft", "closed", "confirmed"] }, $or: [{ createdAt: { $gte: iso(now - 2 * 24 * HOUR) } }, { "care.coordinatorAssignedAt": { $gte: iso(now - 3 * 24 * HOUR) } }] } as never, { projection: { status: 1, createdAt: 1, care: 1, desk: 1, "patient.country": 1 } }).limit(500).toArray()),
    readOr<PatientCase[]>([], (db) => db.collection<PatientCase>("cases").find({ status: "draft", intake: { $ne: null }, consentAt: { $ne: null }, "patient.email": { $nin: [null, ""] }, updatedAt: { $gte: iso(now - RECENT), $lte: iso(now - FIRST_REMINDER) } } as never).limit(200).toArray()),
  ]);
  const to = opsEmail || process.env.OPS_EMAIL?.trim() || null;

  for (const record of live) {
    const link = `${siteBase()}/coordinator/${encodeURIComponent(record._id)}`;
    if (!record.care?.coordinatorId) {
      if (record.desk?.untakenToldAt || Date.parse(workingDue(record.createdAt, TAKE_WITHIN_MIN)) > now || !(await mark(record._id, "untakenToldAt", now))) continue;
      done.untaken += 1;
      await tellCoordinators(`⏰ <b>Case ${record._id} is still waiting</b>\nNobody has taken it in ${TAKE_WITHIN_MIN} minutes.\n<a href="${link}">See it and take it</a>`).catch(() => undefined);
      await notifyOps(to, `Nobody has taken case ${record._id}`, [`Case ${record._id} has waited longer than ${TAKE_WITHIN_MIN} minutes for a coordinator.`, "", `Open the queue: ${siteBase()}/admin/queue`]).catch(() => undefined);
    } else {
      const since = record.care.coordinatorAssignedAt;
      if (!since || record.desk?.lateToldAt || record.desk?.contacts?.length || Date.parse(workingDue(since, CONTACT_WITHIN_MIN)) > now || !(await mark(record._id, "lateToldAt", now))) continue;
      done.late += 1;
      await tellCoordinators(`⏰ <b>The first call for case ${record._id} is late</b>\nCall the patient and note it on the case.\n<a href="${link}#contact">Open the case</a>`, record.care.coordinatorId).catch(() => undefined);
      await notifyOps(to, `First call is late: case ${record._id}`, [`The coordinator holding case ${record._id} has noted no call within ${CONTACT_WITHIN_MIN / 60} hours.`, "", `Open the queue: ${siteBase()}/admin/queue?q=late`]).catch(() => undefined);
    }
  }

  const { sendReminder } = await import("./intake-flow");
  for (const draft of drafts) {
    const sent = draft.desk?.reminders ?? [];
    // Someone has spoken to them, or they asked for a link themselves less than a day ago.
    if (reachedAt(draft.desk) || sent.length >= MAX_REMINDERS) continue;
    const last = sent.at(-1)?.at ?? (draft.intake?.resume ? draft.updatedAt ?? draft.createdAt : null);
    if (last && now - Date.parse(last) < SECOND_REMINDER) continue;
    if ((await sendReminder(draft, now).catch(() => "failed")) === "sent") done.reminded += 1;
  }
  return done;
}
