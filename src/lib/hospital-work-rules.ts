/**
 * The hospital portal's work: where each case referred to a hospital stands,
 * what the hospital has to do next, and its schedule. Pure: no database,
 * tested in scripts/test/hospital-portal.test.mts.
 *
 * A case reaches a hospital when a coordinator checks the file and sends it
 * (the request's `sentAt`). Before the patient accepts, the hospital sees the
 * file without the patient's name and answers it. Once the patient accepts
 * this hospital's price the case is the hospital's: it assigns the treating
 * doctor, sets the dates, writes the visa letter and confirms visits.
 */
import { REPLY_HOURS, type CaseFlow, type HospitalRequest } from "./flow-rules";
import type { JourneyItem, JourneyKind } from "./journey-rules";
import { progress, stateOf, whoseTurn, type StepState, type VisaFile, type VisaPath } from "./visa-rules";

/** The parts of a patient's stay the hospital runs, and may date. */
export const HOSPITAL_KINDS = ["consult", "admission", "procedure", "physio", "discharge", "follow-up"] as const satisfies readonly JourneyKind[];
export type HospitalKind = (typeof HOSPITAL_KINDS)[number];
export const isHospitalKind = (kind: string): kind is HospitalKind => (HOSPITAL_KINDS as readonly string[]).includes(kind);

export const KIND_LABEL: Record<HospitalKind, string> = {
  consult: "Consultation",
  admission: "Admission",
  procedure: "Procedure",
  physio: "Physiotherapy",
  discharge: "Discharge",
  "follow-up": "Follow-up visit",
};

/**
 *   to-answer     sent to the hospital, no reply yet
 *   answer-again  the hospital asked for more, and the patient has answered
 *   replied       the hospital replied; the patient is deciding
 *   ours          the patient accepted this hospital's price
 *   lost          the patient accepted another hospital
 *   declined      the hospital said it cannot treat
 */
export type CaseStage = "to-answer" | "answer-again" | "replied" | "ours" | "lost" | "declined";

export const STAGE_LABEL: Record<CaseStage, string> = {
  "to-answer": "Awaiting your reply",
  "answer-again": "Patient answered your question",
  replied: "Replied, patient deciding",
  ours: "Accepted, your patient",
  lost: "Patient chose another hospital",
  declined: "You declined",
};

export function stageOf(flow: Pick<CaseFlow, "accepted">, request: Pick<HospitalRequest, "id" | "reply" | "answer">): CaseStage {
  if (flow.accepted) return flow.accepted.requestId === request.id ? "ours" : "lost";
  const reply = request.reply;
  if (!reply) return "to-answer";
  if (reply.kind === "cannot") return "declined";
  if (reply.kind === "need-info" && request.answer && request.answer.at > reply.at) return "answer-again";
  return "replied";
}

/** Stages that still want something from the hospital, or are its patients. */
export const isOpenStage = (stage: CaseStage) => stage === "to-answer" || stage === "answer-again" || stage === "replied" || stage === "ours";

export type VisaSummary = {
  /** apply: Shifain files the e-visa and needs the hospital's letter; other paths need nothing from the hospital. */
  path: VisaPath;
  done: number;
  total: number;
  letter: StepState;
  /** The letter is the hospital's to write now: every patient document is in. */
  hospitalTurn: boolean;
  /** The patient's documents are still coming; the letter will be asked for after. */
  waitingForPatient: boolean;
};

export function visaSummary(path: VisaPath, visa: VisaFile | null): VisaSummary | null {
  if (path !== "apply" || !visa) return null;
  const turn = whoseTurn(visa);
  const { done, total } = progress(visa);
  return {
    path,
    done,
    total,
    letter: stateOf(visa, "letter"),
    hospitalTurn: turn?.owner === "hospital",
    waitingForPatient: turn?.owner === "patient",
  };
}

/** One case as the hospital works it. */
export type WorkCase = {
  reference: string;
  requestId: string;
  hospitalId: string;
  hospitalName: string;
  stage: CaseStage;
  sentAt: string | null;
  replyAt: string | null;
  answerAt: string | null;
  doctorId: string | null;
  journey: JourneyItem[];
  visa: VisaSummary | null;
};

/** A doctor visit booked at the hospital. */
export type Visit = {
  id: string;
  reference: string | null;
  hospitalId: string;
  doctorName: string | null;
  date: string;
  start: string;
  status: string;
};

export type TaskKind = "reply" | "reply-again" | "visa-letter" | "assign-doctor" | "set-dates" | "confirm-visit";

export type Task = {
  id: string;
  kind: TaskKind;
  reference: string | null;
  hospitalId: string;
  title: string;
  detail: string | null;
  /** ISO date or date-time by which it should be done; null when nothing is promised. */
  due: string | null;
};

const plusHours = (iso: string, hours: number) => new Date(Date.parse(iso) + hours * 3_600_000).toISOString();
const dated = (item: JourneyItem) => item.status !== "cancelled" && Boolean(item.date);

/** Whether the stay has its main dates: an admission or a procedure with a date. */
export const hasMainDates = (journey: JourneyItem[]) =>
  journey.some((item) => (item.kind === "admission" || item.kind === "procedure") && dated(item));

/** Everything the hospital has to do, soonest first. */
export function tasksFor(cases: WorkCase[], visits: Visit[]): Task[] {
  const tasks: Task[] = [];
  for (const item of cases) {
    const base = { reference: item.reference, hospitalId: item.hospitalId };
    if (item.stage === "to-answer") {
      tasks.push({ ...base, id: `reply-${item.requestId}`, kind: "reply", title: "Reply to a new case", detail: "Can you treat, and at what price?", due: item.sentAt ? plusHours(item.sentAt, REPLY_HOURS) : null });
    }
    if (item.stage === "answer-again") {
      tasks.push({ ...base, id: `again-${item.requestId}`, kind: "reply-again", title: "The patient answered your question", detail: "Read the answer and update your reply.", due: item.answerAt ? plusHours(item.answerAt, REPLY_HOURS) : null });
    }
    if (item.stage !== "ours") continue;
    if (item.visa?.hospitalTurn) {
      tasks.push({ ...base, id: `visa-${item.reference}`, kind: "visa-letter", title: "Upload the visa invitation letter", detail: "On your letterhead, naming the patient, passport and treatment dates.", due: item.visa.letter.at ?? null });
    }
    if (!item.doctorId) {
      tasks.push({ ...base, id: `doctor-${item.reference}`, kind: "assign-doctor", title: "Assign the treating doctor", detail: null, due: null });
    }
    if (!hasMainDates(item.journey)) {
      tasks.push({ ...base, id: `dates-${item.reference}`, kind: "set-dates", title: "Set the admission and procedure dates", detail: null, due: null });
    }
  }
  for (const visit of visits) {
    if (visit.status === "requested") {
      tasks.push({ id: `visit-${visit.id}`, kind: "confirm-visit", reference: visit.reference, hospitalId: visit.hospitalId, title: "Confirm a doctor visit", detail: [visit.doctorName, `${shortDate(visit.date)} ${visit.start}`].filter(Boolean).join(" · "), due: visit.date });
    }
  }
  // Dated tasks first, soonest first; undated after, in the order they were found.
  return tasks
    .map((task, index) => ({ task, index }))
    .sort((a, b) => (a.task.due && b.task.due ? a.task.due.localeCompare(b.task.due) : a.task.due ? -1 : b.task.due ? 1 : a.index - b.index))
    .map(({ task }) => task);
}

export type AgendaEntry = {
  id: string;
  date: string;
  time: string | null;
  label: string;
  detail: string | null;
  reference: string | null;
  hospitalId: string;
  status: string;
  source: "stay" | "visit";
};

/** The hospital's schedule between two dates (inclusive): stay items of its patients and doctor visits. */
export function agendaOf(cases: WorkCase[], visits: Visit[], from: string, to: string): AgendaEntry[] {
  const entries: AgendaEntry[] = [];
  const inRange = (date: string | null): date is string => Boolean(date && date >= from && date <= to);
  for (const item of cases) {
    if (item.stage !== "ours") continue;
    for (const step of item.journey) {
      if (!isHospitalKind(step.kind) || step.status === "cancelled" || !inRange(step.date)) continue;
      entries.push({ id: `j-${step.id}`, date: step.date, time: step.time, label: KIND_LABEL[step.kind], detail: step.title !== KIND_LABEL[step.kind] ? step.title : step.detail, reference: item.reference, hospitalId: item.hospitalId, status: step.status, source: "stay" });
    }
  }
  for (const visit of visits) {
    if (visit.status === "cancelled" || !inRange(visit.date)) continue;
    entries.push({ id: `v-${visit.id}`, date: visit.date, time: visit.start, label: "Doctor visit", detail: visit.doctorName, reference: visit.reference, hospitalId: visit.hospitalId, status: visit.status, source: "visit" });
  }
  return entries.sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")));
}

/** A date to show, in the hospital's own words: "Mon 5 Jan". */
export function shortDate(iso: string): string {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}
