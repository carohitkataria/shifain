/**
 * The patient's seven steps, one at a time: can you help me, do you understand
 * my case, my options, trust and choose, getting there, in India, recovery at
 * home. This file decides which step a case is on, whose turn it is and by
 * when, which parts of the app are open, and which hospital is suggested first.
 * Pure: no database, tested in scripts/test/flow.test.mts.
 */
import { arrivalDate, documentList, visaPathOf, type CaseView, type TodoItem } from "./journey-rules";
import { patientPartDone, visaFileOf } from "./visa-rules";
import type { HospitalRate } from "./pricing-rules";

// ---------------------------------------------------------------- what is kept on the case

export const REPLY_KINDS = ["can-treat", "need-info", "quote", "cannot"] as const;
export type ReplyKind = (typeof REPLY_KINDS)[number];

export const REPLY_CURRENCIES = ["USD", "INR", "EUR"] as const;

export type HospitalReply = {
  kind: ReplyKind;
  /** The whole price for the treatment, for a quote. */
  price: number | null;
  currency: (typeof REPLY_CURRENCIES)[number];
  stayDays: number | null;
  doctorName: string | null;
  includes: string | null;
  /** What the hospital still needs, or anything it wants to add. */
  note: string | null;
  at: string;
};

export type HospitalRequest = {
  id: string;
  hospitalId: string;
  hospitalName: string;
  city: string | null;
  doctorId: string | null;
  doctorName: string | null;
  createdAt: string;
  /** When the coordinator checked the file and sent it; null while it waits for that. */
  sentAt: string | null;
  reply: HospitalReply | null;
  /** What the patient answered to "need more information". */
  answer?: { text: string; at: string } | null;
};

export type HospitalChoice = {
  /** Null: the coordinator chooses. */
  hospitalId: string | null;
  hospitalName: string | null;
  doctorId: string | null;
  doctorName: string | null;
  /** Other hospitals the patient also wants a price from. */
  alsoAsk: string[];
  at: string;
};

export const HOLD_REASONS = ["price", "unfit", "visa", "later", "other"] as const;
export type HoldReason = (typeof HOLD_REASONS)[number];
export const CHECKINS = [
  { key: "week1", days: 7 },
  { key: "week4", days: 28 },
  { key: "month3", days: 90 },
] as const;
export type CheckinKey = (typeof CHECKINS)[number]["key"];
export const FEELINGS = ["good", "same", "worse"] as const;
export type Feeling = (typeof FEELINGS)[number];

export type CaseFlow = {
  choice: HospitalChoice | null;
  requests: HospitalRequest[];
  accepted: { requestId: string; at: string } | null;
  hold: { reason: HoldReason; note: string | null; at: string } | null;
  /** When the patient agreed that the file, without their name, goes to hospitals. */
  sharingAt?: string | null;
  checkins: { key: CheckinKey; feeling: Feeling; note: string | null; at: string }[];
};

export const emptyFlow = (): CaseFlow => ({ choice: null, requests: [], accepted: null, hold: null, sharingAt: null, checkins: [] });
export const flowOf = (record: { flow?: CaseFlow | null }): CaseFlow => ({ ...emptyFlow(), ...(record.flow ?? {}) });

// ---------------------------------------------------------------- which step, whose turn

/** One promise everywhere: a person replies within 48 hours, usually the same day. */
export const REPLY_HOURS = 48;
const plusHours = (iso: string, hours = REPLY_HOURS) => new Date(Date.parse(iso) + hours * 3_600_000).toISOString();
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export type Step = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const STEP_COUNT = 7;
export type Turn = "you" | "shifain" | "hospital" | "none";
export type StepKey =
  | "start"
  | "reading" | "by-hand"
  | "choose-hospital" | "checking" | "hospital-reply" | "need-info" | "no-hospital"
  | "decide"
  | "passport" | "visa" | "visa-waiting" | "dates" | "booking" | "ready"
  | "in-india"
  | "checkin" | "home"
  | "hold";
export type StepState = { step: Step; key: StepKey; turn: Turn; due: string | null };

type FlowCase = CaseView & { createdAt: string; updatedAt?: string | null; flow?: CaseFlow | null; trip?: { status?: string; arrivalDate?: string | null } | null };

const booked = (record: FlowCase, kind: string) => (record.journey ?? []).find((item) => item.kind === kind && item.status !== "cancelled" && item.status !== "pending") ?? null;

/**
 * Whether the patient has said yes to a hospital and its price. Cases older
 * than this flow never recorded a yes: a confirmed status, a hospital price on
 * the bill or a booked trip says the same.
 */
export function hasAccepted(record: FlowCase): boolean {
  if (flowOf(record).accepted) return true;
  return (
    record.status === "confirmed" ||
    record.status === "closed" ||
    record.billing?.quote != null ||
    ["flight-in", "admission", "procedure", "discharge", "flight-out"].some((kind) => booked(record, kind))
  );
}

/** The day the patient went home, or null while they have not. */
export function homeSince(record: FlowCase, today: string): string | null {
  const flight = booked(record, "flight-out");
  if (flight?.date && flight.date < today) return flight.date;
  if (flight?.status === "done") return flight.date ?? today;
  return record.status === "closed" ? flight?.date ?? (record.updatedAt ?? record.createdAt).slice(0, 10) : null;
}

/** The recovery check-in waiting for an answer: only the latest one due, never a pile of missed ones. */
export function dueCheckin(home: string | null, today: string, done: CaseFlow["checkins"]): CheckinKey | null {
  if (!home) return null;
  const due = CHECKINS.filter((item) => addDays(home, item.days) <= today).at(-1);
  // A check-in is for a recovery under way, not for a case closed long ago.
  if (!due || addDays(home, due.days + 60) < today) return null;
  return done.some((item) => item.key === due.key) ? null : due.key;
}

export function stepOf(record: FlowCase | null, today: string): StepState {
  const at = (step: Step, key: StepKey, turn: Turn, due: string | null = null): StepState => ({ step, key, turn, due });
  if (!record || record.status === "draft") return at(1, "start", "you");
  const flow = flowOf(record);
  const accepted = hasAccepted(record);

  const home = homeSince(record, today);
  if (home) return dueCheckin(home, today, flow.checkins) ? at(7, "checkin", "you") : at(7, "home", "none");

  const arrival = arrivalDate(record);
  const arrived = (arrival && arrival <= today) || ["admission", "procedure", "discharge"].some((kind) => booked(record, kind)?.status === "done");
  if (accepted && arrived) return at(6, "in-india", "none");

  const stepNow = accepted ? 5 : flow.requests.some((request) => request.reply?.kind === "quote") ? 4 : record.plan && record.status !== "planning" ? 3 : 2;
  if (flow.hold) return at(stepNow, "hold", "none");

  if (accepted) {
    const passport = documentList(record).find((item) => item.key === "passport");
    const path = visaPathOf(record);
    if (path === "confirm" || path === "choose") return at(5, "visa", "you");
    if (passport?.status === "needed") return at(5, "passport", "you");
    const visa = documentList(record).find((item) => item.key === "visa");
    if ((path === "apply" || path === "own") && visa?.status !== "issued" && visa?.status !== "verified") {
      // The visa page itself knows which of its nine steps is whose; this only leads there.
      // Their part sent in: the hospital and the desk have the next one, not the patient.
      const waiting = visa?.status === "uploaded" || (path === "apply" && patientPartDone(visaFileOf(record as never)));
      return waiting ? at(5, "visa-waiting", "shifain") : at(5, "visa", "you");
    }
    if (!arrival && record.trip?.status !== "sent") return at(5, "dates", "you");
    if (!booked(record, "flight-in") && !arrival) return at(5, "booking", "shifain");
    return at(5, "ready", "none");
  }

  if (stepNow === 4) return at(4, "decide", "you");
  if (stepNow === 2) {
    return record.status === "planning" ? at(2, "reading", "shifain") : at(2, "by-hand", "shifain", plusHours(record.createdAt));
  }

  if (!flow.choice) return at(3, "choose-hospital", "you");
  const open = flow.requests.filter((request) => request.reply?.kind !== "cannot");
  const asks = open.find((request) => request.reply?.kind === "need-info" && (!request.answer || request.answer.at < request.reply.at));
  if (asks) return at(3, "need-info", "you");
  const waiting = open.filter((request) => request.sentAt).sort((a, b) => a.sentAt!.localeCompare(b.sentAt!));
  if (waiting.length) return at(3, "hospital-reply", "hospital", plusHours(waiting[0].answer?.at ?? waiting[0].reply?.at ?? waiting[0].sentAt!));
  if (flow.requests.length && !open.length) return at(3, "no-hospital", "you");
  return at(3, "checking", "shifain", plusHours(flow.choice.at));
}

// ---------------------------------------------------------------- what the app shows

export type AppPart = "home" | "case" | "options" | "messages" | "reports" | "tasks" | "family" | "companions" | "calendar" | "payments" | "trip" | "visa" | "stay" | "translate" | "settings" | "help";
const OPENS_AT: Partial<Record<AppPart, Step>> = { options: 3, companions: 3, calendar: 4, payments: 4, trip: 5, visa: 5, stay: 5, translate: 5 };

/** A part of the app opens when its step comes; chat, reports, family and emergency help are always there. */
export const partOpen = (part: AppPart, step: Step): boolean => step >= (OPENS_AT[part] ?? 1);

/** Passports and visas are for later: before a hospital and price are accepted they are not asked for. */
const TRAVEL: TodoItem["kind"][] = ["document", "family-passport", "visa"];

/** The open items the patient's app shows; `travelling` from the accepted price until they are home. The team's own notes to itself stay on the desk. */
export const patientItems = (items: TodoItem[], travelling: boolean): TodoItem[] =>
  items.filter((item) => !((item.kind === "task" || item.kind === "missing-report") && item.owner === "desk") && (travelling || !TRAVEL.includes(item.kind)));

// ---------------------------------------------------------------- which hospital first

export type Suggestable = { _id: string; name: string; city: string };
export const SHOWN_HOSPITALS = 4;
/** With fewer hospitals than this for the condition, others are shown too, so there is something to compare. */
export const MIN_SHOWN = 2;

/**
 * How well a hospital suits a condition:
 *   specialised — a centre of excellence in the very specialty
 *   related     — treats it, and is a centre of excellence in the same field (heart surgery, for a cardiology case)
 *   treats      — offers the specialty, or has its own price for the disease
 *   field       — offers only another specialty of the same field
 *   none        — nothing on record for it
 */
export const FITS = ["none", "field", "treats", "related", "specialised"] as const;
export type Fit = (typeof FITS)[number];

export function fitOf(input: {
  offers: string[];
  excellence: ReadonlySet<string>;
  /** The specialty the condition needs; null when it is not known yet. */
  specialty: string | null;
  /** Every specialty of the same category, the needed one included. */
  field: string[];
  /** The hospital has its own active price for this disease. */
  priced: boolean;
}): Fit {
  const { specialty } = input;
  const treats = input.priced || (specialty !== null && input.offers.includes(specialty));
  if (specialty && input.excellence.has(specialty)) return "specialised";
  if (treats) return input.field.some((code) => input.excellence.has(code)) ? "related" : "treats";
  return input.field.some((code) => input.offers.includes(code)) ? "field" : "none";
}

/**
 * The hospitals for a disease in the order Shifain suggests them. A hospital
 * the team starred for the disease comes first. Then the ones specialised in
 * it, then the ones that also treat it; within each, the nearer first. Among
 * several starred, specialisation decides, then the higher commission.
 * Hospitals with nothing on record for it come last. Commission is used here,
 * on the server, only between starred hospitals, and never leaves it.
 */
export function suggestHospitals<T extends Suggestable>(
  hospitals: T[],
  rates: Pick<HospitalRate, "hospitalId" | "active" | "starred">[],
  commission: Map<string, number>,
  suits: { fit: (hospital: T) => Fit; km: (hospital: T) => number | null } = { fit: () => "none", km: () => null },
): T[] {
  const starred = new Set(rates.filter((rate) => rate.active && rate.starred).map((rate) => rate.hospitalId));
  const priced = new Set(rates.filter((rate) => rate.active).map((rate) => rate.hospitalId));
  return hospitals
    .map((hospital, index) => {
      const star = starred.has(hospital._id);
      return { hospital, index, star, fit: FITS.indexOf(suits.fit(hospital)), pays: star ? commission.get(hospital._id) ?? -1 : 0, km: suits.km(hospital) ?? Number.MAX_SAFE_INTEGER, priced: priced.has(hospital._id) };
    })
    .sort((a, b) => Number(b.star) - Number(a.star) || b.fit - a.fit || b.pays - a.pays || a.km - b.km || Number(b.priced) - Number(a.priced) || a.index - b.index)
    .map((item) => item.hospital);
}

/** Estimate until the hospital has answered, Confirmed price after: the only two labels a price ever has. */
export const priceLabel = (reply: HospitalReply | null | undefined): "estimate" | "confirmed" => (reply?.kind === "quote" && reply.price !== null ? "confirmed" : "estimate");

/** Why a hospital's reply cannot be taken as it is; null when it can. */
export function replyProblem(input: { kind: string; price: number | null; note: string | null }): "kind" | "price" | "note" | null {
  if (!(REPLY_KINDS as readonly string[]).includes(input.kind)) return "kind";
  if (input.kind === "quote" && !(input.price !== null && input.price > 0 && input.price < 10_000_000)) return "price";
  if (input.kind === "need-info" && !input.note) return "note";
  return null;
}

export type ReplyInput = Omit<HospitalReply, "at" | "kind"> & { kind: string };

/** A hospital's reply as its form posts it, from the private link or the desk. */
export function readReply(form: { get(name: string): unknown }): ReplyInput {
  const text = (name: string, max: number) => String(form.get(name) ?? "").trim().slice(0, max) || null;
  const number = (name: string) => {
    // "4 500", "4,500" and "$4500.00" are all 4500.
    const value = Number((text(name, 20) ?? "").replace(/[^\d.]/g, "") || NaN);
    return Number.isFinite(value) ? Math.round(value) : null;
  };
  const stay = number("stayDays");
  return {
    kind: text("kind", 20) ?? "",
    price: number("price"),
    currency: REPLY_CURRENCIES.find((item) => item === text("currency", 5)) ?? "USD",
    stayDays: stay && stay > 0 && stay <= 365 ? stay : null,
    doctorName: text("doctorName", 120),
    includes: text("includes", 1000),
    note: text("note", 2000),
  };
}
