import "server-only";
import { cache } from "react";
import { allCases, consoleCoordinators, conversations, notifications } from "./console";
import { getDb } from "./db";
import type { DeskActor } from "./desk";
import { coordinatorDesk } from "./desk-notices";
import { enquiries, takeEnquiry, type Enquiry } from "./enquiries";
import type { JourneyCase } from "./journey";
import { byUrgency, caseNotices, type Notice } from "./notice-rules";
import { indiaToday } from "./patient-app";
import { byQueue, caseSteps, draftWaits, enquiryStep, inQueueView, isLate, isOld, missedTries, queueNotices, shortName, takeStep, TAKE_WITHIN_MIN, workingDue, type Contact, type QueueCase, type QueueRow, type QueueStep } from "./queue-rules";

/**
 * The one list of work: every patient somebody at the desk has something to do
 * for, or is waiting on. The owner reads all of it; a coordinator reads what
 * they hold and what nobody holds yet, and of those only enough to decide.
 */

const base = (actor: DeskActor) => (actor.kind === "admin" ? { case: "/admin/cases", enquiry: "/admin/queue/enquiry" } : { case: "/coordinator", enquiry: "/coordinator/enquiry" });

/** Whether this person may read one patient's line, and in full. */
const mayRead = (actor: DeskActor, ownerId: string | null) => actor.kind === "admin" || ownerId === actor.user._id;

function caseRow(record: JourneyCase, actor: DeskActor, unread: { since: string; text: string } | null, now: number, today: string): QueueRow | null {
  const draft = record.status === "draft";
  const ownerId = record.care?.coordinatorId ?? null;
  const item = record as unknown as QueueCase;
  const own = mayRead(actor, ownerId);
  if (!own && ownerId) return null;
  // An unfinished form is shown to coordinators only when the patient agreed to be contacted.
  if (draft && !ownerId && (!draftWaits(item, now) || (!own && !record.consentAt))) return null;
  const href = `${base(actor).case}/${encodeURIComponent(record._id)}`;
  let step: QueueStep;
  let more = 0;
  if (!ownerId) step = takeStep(item);
  else {
    const notices = caseNotices(record, { audience: "coordinator", today, now, link: () => href });
    const steps = caseSteps(item, { now, today, notices, unread });
    if (!steps.length) return null;
    [step] = steps;
    more = steps.filter((other) => other.turn === "us").length - Number(step.turn === "us");
  }
  return {
    key: `case:${record._id}`,
    kind: draft ? "draft" : "case",
    id: record._id,
    name: own ? record.patient.name || record.patient.phone || "Name not read yet" : shortName(record.patient.name),
    country: record.patient.country || null,
    need: record.statedNeed ?? null,
    step,
    more,
    ownerId,
    href: ownerId && step.part ? `${href}#${step.part}` : href,
    phone: own ? record.patient.phone || null : null,
    tries: missedTries(record.desk),
    late: isLate(step, now),
    old: isOld(step, now),
  };
}

function enquiryRow(item: Enquiry, actor: DeskActor, caseOwner: Map<string, string | null>, now: number): QueueRow | null {
  // A chat that already belongs to a case is its coordinator's to answer.
  const ownerId = item.hold?.coordinatorId ?? (item.caseReference ? caseOwner.get(item.caseReference) ?? null : null);
  const own = mayRead(actor, ownerId);
  if (!own && ownerId) return null;
  const held = Boolean(item.hold?.coordinatorId) && !item.hold?.closedAt && !item.hold?.caseReference && !item.caseReference;
  if (!item.label && !held) return null;
  const step: QueueStep = ownerId
    ? enquiryStep({ waiting: item.waiting, since: item.at, phone: item.phone, takenAt: item.hold?.takenAt ?? item.at, desk: item.hold?.desk })
    : { no: 1, key: "take", icon: item.waiting ? "msg" : item.kind === "lead" ? "phone" : "clock", tone: item.waiting ? "rose" : item.kind === "lead" ? "teal" : "amber", label: item.label!, turn: "us", due: workingDue(item.at, TAKE_WITHIN_MIN), since: item.at };
  return {
    key: `enquiry:${item.key}`,
    kind: item.kind,
    id: item.key,
    name: own ? item.name || item.phone || "A visitor" : item.name ? shortName(item.name) : "A visitor",
    country: item.country,
    need: item.need,
    step,
    more: 0,
    ownerId,
    href: `${base(actor).enquiry}?key=${encodeURIComponent(item.key)}`,
    phone: own ? item.phone : null,
    tries: missedTries(item.hold?.desk),
    late: isLate(step, now),
    old: isOld(step, now),
  };
}

const read = cache(async () => Promise.all([allCases(), conversations(), enquiries()]));

/** The queue as this person sees it, the most pressing first. */
export async function queueFor(actor: DeskActor): Promise<QueueRow[]> {
  const [cases, convs, items] = await read();
  const now = Date.now();
  const today = indiaToday();
  const unread = new Map(convs.filter((row) => row.channel === "portal" && row.caseRef && row.waiting).map((row) => [row.caseRef!, { since: row.waitingSince ?? row.at, text: row.last }]));
  const caseOwner = new Map(cases.map((record) => [record._id, record.care?.coordinatorId ?? null]));
  const rows = [
    ...cases.map((record) => caseRow(record, actor, unread.get(record._id) ?? null, now, today)),
    ...items.map((item) => enquiryRow(item, actor, caseOwner, now)),
  ];
  return rows.filter((row): row is QueueRow => row !== null).sort(byQueue);
}

/** The moment a page is drawn, which its clocks count from. */
export const queueNow = () => Date.now();

/** How many lines wait on us now, for the menu. */
export const queueCount = async (actor: DeskActor) => (await queueFor(actor)).filter((row) => inQueueView(row, "now")).length;

/** What this person has waiting, for the bell and the bar. */
export async function noticesFor(actor: DeskActor): Promise<Notice[]> {
  const [rows, team] = await Promise.all([queueFor(actor), consoleCoordinators()]);
  const nameOf = (id: string) => team.find((item) => item._id === id)?.name ?? "A coordinator";
  const own = actor.kind === "admin" ? await notifications() : (await coordinatorDesk(actor.user._id)).flatMap((row) => row.notices);
  return [...own, ...queueNotices(rows, actor.kind === "admin" ? "owner" : "coordinator", nameOf)].sort(byUrgency);
}

/** A case nobody holds, as a coordinator may see it before taking it; null when it is not free. */
export async function freeCase(reference: string): Promise<{ id: string; name: string; country: string; need: string | null; draft: boolean; locale: string; files: number; flag: boolean; step: QueueStep } | null> {
  const record = (await allCases()).find((item) => item._id === reference.trim().toUpperCase());
  if (!record || record.care?.coordinatorId || record.status === "closed" || (record.status === "draft" && !record.consentAt)) return null;
  return { id: record._id, name: shortName(record.patient.name), country: record.patient.country, need: record.statedNeed ?? null, draft: record.status === "draft", locale: record.locale, files: record.reports?.length ?? 0, flag: Boolean((record as unknown as QueueCase).plan?.redFlag?.present), step: takeStep(record as unknown as QueueCase) };
}

// ---------------------------------------------------------------- taking a case

/** Takes a case nobody holds. One write decides it, so two presses at once give it to one person. */
export async function takeCase(reference: string, by: { id: string; name: string }): Promise<boolean> {
  const at = new Date().toISOString();
  const result = await (await getDb()).collection<JourneyCase>("cases").updateOne(
    { _id: reference, "care.coordinatorId": null, $or: [{ status: { $nin: ["draft", "closed"] } }, { status: "draft", consentAt: { $ne: null } }] } as never,
    { $set: { "care.coordinatorId": by.id, "care.coordinatorAssignedAt": at, "care.updatedAt": at, updatedAt: at }, $push: { planEdits: { at, via: "coordinator", change: "Care team updated: coordinatorId" } } } as never,
  );
  return result.modifiedCount === 1;
}

/** Who holds an enquiry: its own holder, or the coordinator of the case it belongs to. */
export async function holderOf(item: Enquiry): Promise<string | null> {
  if (item.hold?.coordinatorId || !item.caseReference) return item.hold?.coordinatorId ?? null;
  const record = await (await getDb()).collection<JourneyCase>("cases").findOne({ _id: item.caseReference } as never, { projection: { care: 1 } });
  return record?.care?.coordinatorId ?? null;
}

/** Takes an enquiry. One that belongs to a case nobody holds brings the case with it, so the two never part. */
export async function takeLine(item: Enquiry, by: { id: string; name: string }): Promise<boolean> {
  const holder = await holderOf(item);
  if (holder) return holder === by.id;
  if (item.caseReference) {
    if (await takeCase(item.caseReference, by)) return true;
    // Somebody was quicker; otherwise the case is closed or gone, and the message is still to be answered.
    const now = await holderOf(item);
    if (now) return now === by.id;
  }
  return takeEnquiry(item.key, by.id);
}

/** Gives a case back to the queue, with a word for whoever takes it next. */
export async function releaseCase(reference: string, by: { id: string; name: string }, note: string): Promise<boolean> {
  const at = new Date().toISOString();
  const result = await (await getDb()).collection<JourneyCase>("cases").updateOne(
    { _id: reference, "care.coordinatorId": by.id } as never,
    { $set: { "care.coordinatorId": null, "care.coordinatorAssignedAt": null, "care.updatedAt": at, updatedAt: at, "desk.handover": { at, by: by.name, note } }, $push: { planEdits: { at, via: "coordinator", change: "Care team updated: coordinatorId" } } } as never,
  );
  return result.modifiedCount === 1;
}

export async function logCaseContact(reference: string, contact: Contact, nextCallAt: string | null): Promise<void> {
  await (await getDb()).collection<JourneyCase>("cases").updateOne(
    { _id: reference } as never,
    { $push: { "desk.contacts": contact }, $set: { "desk.nextCallAt": nextCallAt, updatedAt: contact.at } } as never,
  );
}
