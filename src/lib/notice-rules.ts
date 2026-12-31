import type { CaseStatus } from "./cases";
import type { CaseTask, DoctorChangeRequest, Ride } from "./journey-rules";

/**
 * What needs a person, and why. Pure rules, no database, so each one is tested
 * (scripts/test/notices.test.mts). The console bell, the bar under the header,
 * "Needs you now" on both home pages and the case badge all read these, so they
 * can never disagree about what is waiting.
 */

export type NoticeTone = "red" | "brand" | "amber" | "sky" | "teal" | "rose";
export type Notice = {
  /** Stays the same while the same thing is waiting, so a hidden one stays hidden and a new one shows. */
  key: string;
  icon: string;
  tone: NoticeTone;
  title: string;
  sub: string;
  href: string;
  /** When it started waiting; null when the record does not say. */
  at: string | null;
  /** 0 = someone is waiting right now, 1 = today's work, 2 = can wait. */
  rank: 0 | 1 | 2;
};

const MINUTE = 60_000;
const DAY = 86_400_000;

/** A new enquiry gets this long to verify itself, or a chat to go on, before it counts as abandoned. */
export const ABANDONED_AFTER_MIN = 20;
/** Older than this, an unfinished enquiry is history, not work. */
export const RECENT_DAYS = 14;

const age = (iso: string | null | undefined, now: number) => (iso ? now - Date.parse(iso) : Number.NaN);
export const abandoned = (iso: string | null | undefined, now: number) => age(iso, now) >= ABANDONED_AFTER_MIN * MINUTE && age(iso, now) <= RECENT_DAYS * DAY;

// ---------------------------------------------------------------- cases

export type NoticeCase = {
  _id: string;
  status: CaseStatus;
  createdAt: string;
  updatedAt?: string | null;
  statedNeed?: string | null;
  planError?: string | null;
  patient: { name: string; country: string; phone?: string | null; email?: string | null };
  care?: { coordinatorId?: string | null; coordinatorAssignedAt?: string | null } | null;
  requests?: Pick<DoctorChangeRequest, "id" | "status" | "reasons" | "createdAt">[];
  appointments?: { id: string; status: string; date: string; window: string; requestedAt?: string }[];
  rides?: Pick<Ride, "id" | "status" | "to" | "address" | "when" | "requestedAt">[];
  tasks?: Pick<CaseTask, "id" | "status" | "owner" | "title" | "due" | "createdAt">[];
};

/** A form left unfinished by someone we can reach. Without a number or an email there is nobody to call. */
export const draftWaits = (record: Pick<NoticeCase, "status" | "createdAt" | "updatedAt" | "patient">, now: number) =>
  record.status === "draft" && Boolean(record.patient.phone || record.patient.email) && abandoned(record.updatedAt ?? record.createdAt, now);

/** A live case nobody owns. Every channel opens cases as "planning", so the status alone never says "new". */
export const isUnassigned = (record: Pick<NoticeCase, "status" | "care">) => record.status !== "draft" && record.status !== "closed" && !record.care?.coordinatorId;

const who = (record: NoticeCase) => [record.patient.country, record.statedNeed].filter(Boolean).join(" · ");

/** Everything waiting on the desk in one case. `link` turns a case (and a part of it) into an address. */
export function caseNotices(record: NoticeCase, opts: { audience: "owner" | "coordinator"; today: string; now: number; link: (reference: string, part?: string) => string }): Notice[] {
  const { audience, today, now, link } = opts;
  const out: Notice[] = [];
  const name = record.patient.name;
  if (record.status === "closed") return out;

  if (record.status === "plan-failed") {
    out.push({ key: `plan-failed:${record._id}`, icon: "alert", tone: "red", title: `Write the plan for ${name}`, sub: record.planError ?? "The automatic plan failed", href: link(record._id, "plan"), at: record.updatedAt ?? record.createdAt, rank: 0 });
  }
  if (audience === "owner" && isUnassigned(record)) {
    out.push({ key: `unassigned:${record._id}`, icon: "user-plus", tone: "brand", title: `New case: ${name}`, sub: `${who(record)} · no coordinator yet`, href: link(record._id), at: record.createdAt, rank: 0 });
  }
  if (audience === "owner" && draftWaits(record, now)) {
    out.push({ key: `draft:${record._id}`, icon: "clock", tone: "amber", title: `${name} stopped before finishing`, sub: `${who(record)} · call to help`, href: link(record._id), at: record.createdAt, rank: 0 });
  }
  if (audience === "coordinator" && record.care?.coordinatorAssignedAt && age(record.care.coordinatorAssignedAt, now) <= 3 * DAY) {
    out.push({ key: `assigned:${record._id}:${record.care.coordinatorAssignedAt}`, icon: "user-plus", tone: "brand", title: `New patient: ${name}`, sub: `${who(record)} · assigned to you`, href: link(record._id), at: record.care.coordinatorAssignedAt, rank: 0 });
  }
  for (const ride of record.rides ?? []) {
    if (ride.status !== "requested") continue;
    out.push({ key: `ride:${record._id}:${ride.id}`, icon: "car", tone: "amber", title: `Car for ${name}`, sub: `To ${ride.address || ride.to}, ${ride.when === "now" ? "now" : ride.when.replace("T", " ")}`, href: link(record._id, "rides"), at: ride.requestedAt, rank: ride.when === "now" ? 0 : 1 });
  }
  for (const call of record.appointments ?? []) {
    if (call.status !== "requested") continue;
    out.push({ key: `call:${record._id}:${call.id}`, icon: "phone", tone: "amber", title: `${name} asked for a call`, sub: `${call.date}, ${call.window}`, href: link(record._id, "calls"), at: call.requestedAt ?? null, rank: call.date <= today ? 0 : 1 });
  }
  for (const request of record.requests ?? []) {
    if (request.status !== "open") continue;
    out.push({ key: `doctor:${record._id}:${request.id}`, icon: "repeat", tone: "brand", title: `${name} wants another doctor`, sub: request.reasons.join(", ") || "No reason given", href: link(record._id, "care"), at: request.createdAt, rank: 1 });
  }
  for (const task of record.tasks ?? []) {
    if (task.status !== "open" || task.owner !== "desk" || (task.due && task.due > today)) continue;
    out.push({ key: `task:${record._id}:${task.id}`, icon: "check", tone: "sky", title: task.title, sub: `${name}${task.due ? ` · due ${task.due}` : ""}`, href: link(record._id, "tasks"), at: task.createdAt, rank: task.due && task.due < today ? 1 : 2 });
  }
  return out;
}

// ---------------------------------------------------------------- website chat

/**
 * How many of a visitor's messages wait on a person. Once a coordinator has
 * taken the chat over, everything written since their last reply counts (the
 * assistant is quiet, so nobody else will answer). Otherwise a visitor waits
 * when they asked for a person and no coordinator has written since.
 */
export function chatWaiting(chat: { handoff?: boolean; humanRequestedAt?: string | null; messages: { role: string; ts: string }[] }): number {
  const lastReply = [...chat.messages].reverse().find((message) => message.role === "coordinator")?.ts ?? "";
  if (chat.handoff) return chat.messages.filter((message) => message.role === "user" && message.ts > lastReply).length;
  return chat.humanRequestedAt && chat.humanRequestedAt > lastReply ? 1 : 0;
}

export type NoticeChat = { id: string; name: string | null; phone: string | null; country?: string | null; treatment?: string | null; caseReference: string | null; waiting: number; handoff: boolean; updatedAt: string };

/** A chat with someone waiting, or one that stopped after leaving a number and never became a case. */
export function chatNotice(chat: NoticeChat, now: number, via: "Website chat" | "Telegram", href: string): Notice | null {
  const name = chat.name || chat.phone || "A visitor";
  if (chat.waiting && age(chat.updatedAt, now) <= RECENT_DAYS * DAY) {
    return { key: `chat:${chat.id}:${chat.handoff ? chat.waiting : "ask"}`, icon: "msg", tone: "rose", title: chat.handoff ? `${name} wrote back` : `${name} asked for a person`, sub: via, href, at: chat.updatedAt, rank: 0 };
  }
  if (!chat.caseReference && chat.phone && abandoned(chat.updatedAt, now)) {
    return { key: `unfinished:${chat.id}`, icon: "clock", tone: "amber", title: `${name} left before finishing`, sub: [via, chat.phone, chat.treatment || chat.country].filter(Boolean).join(" · "), href, at: chat.updatedAt, rank: 0 };
  }
  return null;
}

// ---------------------------------------------------------------- order

/** Most urgent first; within the same urgency, whoever has waited longest. */
export const byUrgency = (a: Notice, b: Notice) => a.rank - b.rank || (a.at ?? "9").localeCompare(b.at ?? "9");

/** How long something has waited, in a word or two. */
export function waited(iso: string | null, now = Date.now()): string | null {
  const minutes = Math.floor(age(iso, now) / MINUTE);
  if (!Number.isFinite(minutes) || minutes < 0) return null;
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} h`;
  return `${Math.floor(minutes / (60 * 24))} d`;
}
