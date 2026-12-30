import type { CaseStatus } from "./cases";
import { flowOf, stepOf, type CaseFlow } from "./flow-rules";
import type { CaseView } from "./journey-rules";
import { RECENT_DAYS, abandoned, type Notice, type NoticeTone } from "./notice-rules";

/**
 * The desk's queue: one line per patient, with the one step that comes next,
 * whose turn it is and by when. The patient's own seven steps (flow-rules.ts)
 * say where a case stands; this turns that into what a coordinator does about
 * it. Pure, tested in scripts/test/queue.test.mts.
 */

// ---------------------------------------------------------------- the clock

/** The desk works these hours in India, every day; clocks for calling people stand still outside them. */
export const DESK_OPENS = 9;
export const DESK_CLOSES = 20;
export const TAKE_WITHIN_MIN = 30;
export const CONTACT_WITHIN_MIN = 120;
/** A patient whose turn it is gets this long before we call to help. */
export const NUDGE_AFTER_DAYS = 3;
export const MAX_TRIES = 3;
export const MAX_REMINDERS = 2;

const MINUTE = 60_000;
const DAY = 86_400_000;
const INDIA = 330 * MINUTE;

/** `minutes` of desk time after `iso`. */
export function workingDue(iso: string, minutes: number): string {
  let at = Date.parse(iso) + INDIA;
  let left = minutes * MINUTE;
  for (;;) {
    const midnight = Math.floor(at / DAY) * DAY;
    const opens = midnight + DESK_OPENS * 60 * MINUTE;
    const closes = midnight + DESK_CLOSES * 60 * MINUTE;
    if (at < opens) at = opens;
    if (at >= closes) {
      at = opens + DAY;
      continue;
    }
    if (left <= closes - at) return new Date(at + left - INDIA).toISOString();
    left -= closes - at;
    at = opens + DAY;
  }
}

/** The next morning at ten in India: when a call nobody answered is tried again. */
export const nextTry = (now: number) => new Date((Math.floor((now + INDIA - DESK_OPENS * 60 * MINUTE) / DAY) + 1) * DAY + 10 * 60 * MINUTE - INDIA).toISOString();

const plusDays = (iso: string, days: number) => new Date(Date.parse(iso) + days * DAY).toISOString();
/** The end of a day in India, for work that has a day and no hour. */
const endOf = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) + DESK_CLOSES * 60 * MINUTE - INDIA).toISOString();

// ---------------------------------------------------------------- calls with the patient

export const CONTACT_WAYS = ["phone", "whatsapp", "telegram", "email", "app"] as const;
export type ContactWay = (typeof CONTACT_WAYS)[number];
export type Contact = { at: string; by: string; way: ContactWay; reached: boolean; language: string | null; bestTime: string | null; note: string | null };

/** What the desk keeps about reaching one person, on the case or on the enquiry. */
export type DeskLog = {
  contacts?: Contact[];
  /** When to call next: what was agreed, or the next try after nobody answered. */
  nextCallAt?: string | null;
  /** Emails asking the patient to finish, each with its own link. */
  reminders?: { at: string; hash: string; expiresAt: string }[];
  /** Why the last coordinator gave it back, for whoever takes it next. The patient never sees it. */
  handover?: { at: string; by: string; note: string } | null;
  /** The team was told once that nobody took it, and once that the first call is late. */
  untakenToldAt?: string | null;
  lateToldAt?: string | null;
};

export const reachedAt = (desk?: DeskLog | null) => desk?.contacts?.find((item) => item.reached)?.at ?? null;
/** Calls nobody answered since the last one that was. */
export function missedTries(desk?: DeskLog | null): number {
  let count = 0;
  for (const item of [...(desk?.contacts ?? [])].reverse()) {
    if (item.reached) break;
    count += 1;
  }
  return count;
}

// ---------------------------------------------------------------- the desk's nine steps

export const DESK_STEPS = ["New", "First call", "Plan", "Case file", "Hospital prices", "Decision", "Visa and travel", "In India", "Recovery"] as const;

export type QueueTurn = "us" | "patient" | "hospital";
export type QueueStep = { no: number; key: string; icon: string; tone: NoticeTone; label: string; turn: QueueTurn; due: string | null; since: string | null; part?: string; urgent?: boolean };

export type QueueCase = CaseView & {
  _id: string;
  status: CaseStatus;
  createdAt: string;
  updatedAt?: string | null;
  patient: { name: string; phone: string; country: string; email?: string | null };
  statedNeed?: string | null;
  consentAt?: string | null;
  reports?: unknown[];
  intake?: { helper?: unknown } | null;
  plan?: { redFlag?: { present: boolean } } | null;
  caseFile?: { checkedAt: string | null } | null;
  flow?: CaseFlow | null;
  care?: { coordinatorId?: string | null; coordinatorAssignedAt?: string | null } | null;
  desk?: DeskLog | null;
};

const TASK_PARTS: Record<string, string> = { ride: "rides", call: "calls", doctor: "care", task: "tasks" };

/** What the case itself needs next, from the patient's step. Null when nothing is due from anyone. */
function flowStep(record: QueueCase, today: string): QueueStep | null {
  const state = stepOf(record as never, today);
  const flow = flowOf(record);
  const changed = record.updatedAt ?? record.createdAt;
  const us = (no: number, key: string, icon: string, label: string, due: string | null, part: string, since: string | null = changed): QueueStep => ({ no, key, icon, tone: "brand", label, turn: "us", due, since, part });
  const them = (no: number, key: string, icon: string, waiting: string, call: string, since: string): QueueStep & { call: string } => ({ no, key, icon, tone: "sky", label: waiting, turn: "patient", due: plusDays(since, NUDGE_AFTER_DAYS), since, part: "contact", call });

  switch (state.key) {
    case "reading":
      return null;
    case "by-hand":
      return { ...us(3, "plan", "pencil", "Write the plan", state.due, "plan", record.createdAt), tone: record.status === "plan-failed" ? "red" : "brand" };
    case "choose-hospital":
      return them(5, "choose", "hospital", "Choosing a hospital", "Call: no hospital chosen yet", changed);
    case "need-info":
      return them(5, "need-info", "help", "A hospital asked the patient something", "Call: a hospital is waiting for their answer", changed);
    case "no-hospital":
      return us(5, "no-hospital", "hospital", "Every hospital said no: add another", null, "case-file-card");
    case "checking":
    case "hospital-reply": {
      if (!record.caseFile?.checkedAt) return us(4, "check-file", "file", "Check the case file", state.due, "case-file-card", flow.choice?.at ?? changed);
      const unsent = flow.requests.filter((request) => !request.sentAt && !request.reply);
      if (unsent.length) return us(4, "send-file", "send", `Send the file to ${unsent.length === 1 ? unsent[0].hospitalName : `${unsent.length} hospitals`}`, state.due, "case-file-card", unsent[0].createdAt);
      if (state.key === "checking") return us(4, "pick-hospital", "hospital", "Choose hospitals for the patient", state.due, "case-file-card", flow.choice?.at ?? changed);
      const asked = flow.requests.filter((request) => request.sentAt && !request.reply);
      const who = asked.length === 1 ? asked[0].hospitalName : asked.length ? `${asked.length} hospitals` : "the hospital";
      return { no: 5, key: "chase", icon: "hospital", tone: "sky", label: `Waiting for ${who}`, turn: "hospital", due: state.due, since: asked[0]?.sentAt ?? changed, part: "case-file-card", call: `Chase ${who} for a price` } as QueueStep;
    }
    case "decide": {
      const quoted = flow.requests.flatMap((request) => (request.reply?.kind === "quote" ? [request.reply.at] : [])).sort();
      return them(6, "decide", "wallet", "Deciding on a price", "Call: help them decide on the price", quoted.at(-1) ?? changed);
    }
    case "hold":
      return us(6, "hold", "phone", "Paused by the patient: offer help", flow.hold ? workingDue(flow.hold.at, CONTACT_WITHIN_MIN) : null, "contact", flow.hold?.at ?? changed);
    case "passport":
      return them(7, "passport", "file", "Sending their passport", "Call: passport still missing", changed);
    case "visa":
      return them(7, "visa", "globe", "Working on their visa", "Call: visa has not moved", changed);
    case "visa-waiting":
      return us(7, "visa-check", "globe", "Check the visa", plusDays(changed, 1), "documents");
    case "dates":
      return them(7, "dates", "calendar", "Choosing travel dates", "Call: agree the travel dates", changed);
    case "booking":
      return us(7, "booking", "plane", "Book the journey", plusDays(changed, 2), "journey");
    default:
      return null;
  }
}

/** Everything open on a case somebody holds, the next step first. */
export function caseSteps(record: QueueCase, opts: { now: number; today: string; notices: Notice[]; unread: { since: string; text: string } | null }): QueueStep[] {
  const { now, today, notices, unread } = opts;
  const out: QueueStep[] = [];
  if (record.status === "closed") return out;
  const desk = record.desk;
  const assigned = record.care?.coordinatorAssignedAt ?? null;
  const tries = missedTries(desk);
  const talked = desk?.contacts?.at(-1)?.at ?? null;

  if (unread) out.push({ no: 0, key: "reply", icon: "msg", tone: "rose", label: "Reply to their message", turn: "us", due: workingDue(unread.since, CONTACT_WITHIN_MIN), since: unread.since, part: "messages" });
  for (const notice of notices) {
    const [kind] = notice.key.split(":");
    const part = TASK_PARTS[kind];
    if (!part) continue;
    const due = notice.rank === 0 ? workingDue(notice.at ?? record.createdAt, TAKE_WITHIN_MIN) : endOf(today);
    out.push({ no: 0, key: kind, icon: notice.icon, tone: notice.tone, label: notice.title.replace(` for ${record.patient.name}`, "").replace(`${record.patient.name} `, "Patient "), turn: "us", due, since: notice.at, part });
  }

  const called = Boolean(reachedAt(desk));
  if (record.status === "draft") {
    // Their own form, unfinished: a call, until they are reached; then the case can be opened with them.
    const due = desk?.nextCallAt ?? workingDue(assigned ?? record.createdAt, CONTACT_WITHIN_MIN);
    out.push(called ? { no: 1, key: "open-draft", icon: "check", tone: "amber", label: "Finish the case with them", turn: "us", due, since: talked, part: "contact" } : { no: 2, key: "help", icon: "phone", tone: "amber", label: "Call to help them finish", turn: "us", due, since: record.createdAt, part: "contact" });
  } else if (assigned && !called && !["confirmed"].includes(record.status) && !flowOf(record).accepted) {
    // Cases held since before calls were recorded carry no assignment time, and are not asked for a first call.
    out.push({ no: 2, key: "call", icon: "phone", tone: "brand", label: tries ? `Call again, ${tries} ${tries === 1 ? "try" : "tries"} so far` : "Make the first call", turn: "us", due: desk?.nextCallAt ?? workingDue(assigned, CONTACT_WITHIN_MIN), since: talked ?? assigned, part: "contact" });
  }

  const step = record.status === "draft" ? null : flowStep(record, today);
  if (step) {
    const { call, ...plain } = step as QueueStep & { call?: string };
    let due = plain.due;
    if (plain.turn === "patient") {
      // The wait counts from the last talk; a time agreed with them comes before any rule.
      if (talked && talked > (plain.since ?? "")) due = plusDays(talked, NUDGE_AFTER_DAYS);
      if (desk?.nextCallAt && desk.nextCallAt > (talked ?? "")) due = desk.nextCallAt;
    }
    // While the first call is still to be made, that call covers a patient who has gone quiet.
    const firstCall = plain.turn === "patient" && out.some((item) => item.key === "call");
    const overdue = !firstCall && plain.turn !== "us" && due !== null && Date.parse(due) <= now;
    out.push(overdue ? { ...plain, due, turn: "us", icon: plain.turn === "patient" ? "phone" : plain.icon, tone: "amber", label: call ?? plain.label } : { ...plain, due });
  } else if (called && desk?.nextCallAt && desk.nextCallAt > (talked ?? "") && record.status !== "draft") {
    out.push({ no: 0, key: "agreed-call", icon: "phone", tone: "brand", label: "Call as agreed", turn: "us", due: desk.nextCallAt, since: talked, part: "contact" });
  }

  if (record.plan?.redFlag?.present && !called && record.status !== "confirmed") for (const item of out) if (item.key === "call") Object.assign(item, { urgent: true, tone: "red", label: "Urgent signs in the reports: call now" });
  return out.sort((a, b) => bySteps(a, b, now));
}

const TURN: Record<QueueTurn, number> = { us: 0, hospital: 1, patient: 2 };
/** Ours before theirs, urgent first, then whichever is due soonest. */
function bySteps(a: QueueStep, b: QueueStep, now: number): number {
  // A call that is agreed for later does not hide work that can be done now.
  const later = (step: QueueStep) => Number((step.key === "call" || step.key === "help") && step.due !== null && Date.parse(step.due) - now > 6 * 60 * MINUTE);
  return TURN[a.turn] - TURN[b.turn] || Number(b.urgent ?? false) - Number(a.urgent ?? false) || later(a) - later(b) || (a.due ?? "9").localeCompare(b.due ?? "9");
}

/** What somebody holding an enquiry (a chat, a lead) does next: there is no case yet, so it ends in one or is closed. */
export function enquiryStep(item: { waiting: number; since: string; phone: string | null; takenAt: string; desk?: DeskLog | null }): QueueStep {
  const base = { no: 2, turn: "us" as const, tone: "brand" as NoticeTone };
  const tries = missedTries(item.desk);
  const talked = item.desk?.contacts?.at(-1)?.at ?? null;
  if (item.waiting) return { ...base, key: "reply", icon: "msg", tone: "rose", label: "Reply to their message", due: workingDue(item.since > item.takenAt ? item.since : item.takenAt, CONTACT_WITHIN_MIN), since: item.since };
  if (item.phone && !reachedAt(item.desk)) return { ...base, key: "call", icon: "phone", label: tries ? `Call again, ${tries} ${tries === 1 ? "try" : "tries"} so far` : "Make the first call", due: item.desk?.nextCallAt ?? workingDue(item.takenAt, CONTACT_WITHIN_MIN), since: talked ?? item.takenAt };
  return { ...base, key: "open-case", icon: "case", label: "Open a case, or close this", due: item.desk?.nextCallAt ?? plusDays(talked ?? item.takenAt, 1), since: talked ?? item.takenAt };
}

// ---------------------------------------------------------------- the lines of the queue

export type QueueRow = {
  key: string;
  kind: "case" | "draft" | "web" | "telegram" | "lead";
  /** The case number, or the enquiry's key: what "Take it" sends. */
  id: string;
  name: string;
  country: string | null;
  need: string | null;
  step: QueueStep;
  /** Other things waiting on us for the same patient. */
  more: number;
  ownerId: string | null;
  href: string;
  phone: string | null;
  tries: number;
  late: boolean;
  /** Late for longer than two weeks: a backlog to decide on, not today's work. */
  old: boolean;
};

export const isLate = (step: QueueStep, now: number) => step.turn === "us" && step.due !== null && Date.parse(step.due) <= now;
export const isOld = (step: QueueStep, now: number) => {
  const from = step.due ?? step.since;
  return from !== null && now - Date.parse(from) > RECENT_DAYS * DAY;
};

/** The step of something nobody holds yet. */
export function takeStep(record: Pick<QueueCase, "status" | "createdAt" | "plan">): QueueStep {
  const draft = record.status === "draft";
  const urgent = Boolean(record.plan?.redFlag?.present);
  return {
    no: 1,
    key: "take",
    icon: draft ? "clock" : "user-plus",
    tone: urgent ? "red" : draft ? "amber" : "brand",
    label: urgent ? "Urgent signs in the reports" : draft ? "Stopped before finishing" : "New case",
    turn: "us",
    due: workingDue(record.createdAt, TAKE_WITHIN_MIN),
    since: record.createdAt,
    urgent,
  };
}

/** Whether an unfinished form belongs in the queue: it has stopped, and there is a way to reach them. */
export const draftWaits = (record: Pick<QueueCase, "status" | "createdAt" | "updatedAt" | "patient">, now: number) =>
  record.status === "draft" && Boolean(record.patient.phone || record.patient.email) && abandoned(record.updatedAt ?? record.createdAt, now);

/** What a coordinator may read before taking a case: enough to decide, nothing that identifies. */
export function shortName(name: string): string {
  const [first = "", ...rest] = name.trim().split(/\s+/);
  if (!first || /\d/.test(first)) return "A patient";
  const last = rest.at(-1)?.match(/\p{L}/u)?.[0];
  return last ? `${first} ${last.toUpperCase()}.` : first;
}

export const byQueue = (a: QueueRow, b: QueueRow) =>
  TURN[a.step.turn] - TURN[b.step.turn] || Number(b.step.urgent ?? false) - Number(a.step.urgent ?? false) || Number(b.late) - Number(a.late) || (a.step.due ?? "9").localeCompare(b.step.due ?? "9");

export const QUEUE_VIEWS = ["now", "take", "late", "waiting", "old"] as const;
export type QueueView = (typeof QUEUE_VIEWS)[number];
export function inQueueView(row: QueueRow, view: QueueView): boolean {
  if (view === "old") return row.old;
  if (row.old) return false;
  if (view === "waiting") return row.step.turn !== "us";
  if (row.step.turn !== "us") return false;
  return view === "take" ? row.ownerId === null : view === "late" ? row.late : true;
}

/** "in 25 min", "2 h late": the clock on a line. */
export function clock(due: string | null, now: number): string | null {
  if (!due) return null;
  const minutes = Math.round((Date.parse(due) - now) / MINUTE);
  const size = Math.abs(minutes);
  const words = size < 60 ? `${Math.max(size, 1)} min` : size < 60 * 48 ? `${Math.round(size / 60)} h` : `${Math.round(size / (60 * 24))} d`;
  return minutes >= 0 ? `in ${words}` : `${words} late`;
}

/** The lines of the queue worth a bell: something to take, and for the owner what has gone wrong. */
export function queueNotices(rows: QueueRow[], audience: "owner" | "coordinator", nameOf: (id: string) => string): Notice[] {
  const out: Notice[] = [];
  for (const row of rows) {
    if (row.old) continue;
    const what = [row.need, row.country].filter(Boolean).join(" · ");
    if (audience === "coordinator" && !row.ownerId) out.push({ key: `take:${row.key}`, icon: row.step.icon, tone: row.step.tone, title: `To take: ${row.name}`, sub: [row.step.label, what].filter(Boolean).join(" · "), href: row.href, at: row.step.since, rank: row.step.urgent ? 0 : 1 });
    if (audience === "owner" && row.ownerId && row.tries >= MAX_TRIES) out.push({ key: `unreached:${row.key}`, icon: "phone", tone: "amber", title: `${row.name} has not answered ${row.tries} calls`, sub: `${nameOf(row.ownerId)} · decide what to do`, href: row.href, at: row.step.since, rank: 1 });
    else if (audience === "owner" && row.ownerId && row.late && row.step.key === "call") out.push({ key: `late-call:${row.key}`, icon: "clock", tone: "red", title: `First call to ${row.name} is late`, sub: `${nameOf(row.ownerId)} holds the case`, href: row.href, at: row.step.due, rank: 0 });
  }
  return out;
}
