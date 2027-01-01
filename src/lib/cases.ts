import "server-only";
import crypto from "node:crypto";
import { getDb } from "./db";
import { caseNumber, countryCodeFor, MIN_PHONE_DIGITS, phonesMatch } from "./access-rules";
import type { Plan } from "./ai/plan-schema";
import type { CaseField, CaseFile, FileReading } from "./case-reader-rules";
import type { CaseFlow } from "./flow-rules";
import type { DeskLog } from "./queue-rules";

/**
 * "draft": kept but not opened yet. The request used a phone or email that
 * already belongs to an account or earlier case, so it waits until that
 * patient signs in or confirms a code (activateDraft). Nothing is planned,
 * sent or shown to the patient while it waits.
 */
export type CaseStatus = "draft" | "new" | "planning" | "planned" | "plan-failed" | "confirmed" | "closed";

export type CaseReport = {
  /** Matches the stored file's id, so a coordinator can open it. */
  id?: string;
  filename: string;
  mediaType: string;
  bytes: number;
  /** Who added it: the patient (the default, for older files), the hospital or the Shifain desk. */
  source?: "patient" | "hospital" | "shifain";
  kind?: "report" | "prescription" | "bill" | "document";
  /** For a document, which checklist line it answers. */
  docKey?: import("./journey-rules").DocKey;
};

/** How the patient told us about their problem. */
export type IntakeRoute = "reports" | "description" | "questions";

/** Where the case came in. Separate from `referredBy`, which only holds a partner id. */
export type CaseSource = "website" | "web-chat" | "telegram" | "partner-portal" | "coordinator";

export type PatientCase = {
  _id: string;
  status: CaseStatus;
  createdAt: string;
  updatedAt: string | null;
  locale: string;
  patient: { name: string; phone: string; country: string; /** Used to put nearer hospitals first. */ city?: string | null; email: string | null };
  statedNeed: string | null;
  intakeRoute: IntakeRoute;
  /** Set when the uploaded files could not be stored, so nobody tells the patient they were kept. */
  reportsNotStored?: boolean;
  description: string | null;
  answers: Record<string, string> | null;
  reports: CaseReport[];
  plan: Plan | null;
  /** When the plan was last written. */
  planAt?: string | null;
  planError: string | null;
  /** Older cases predate this; see `sourceOf` in referrals. */
  source?: CaseSource;
  /** The partner user credited with this case, or null. Never a channel name. */
  referredBy: string | null;
  /** What the patient told us they want, by voice or chat, after the plan was made. */
  preferences?: PatientPreferences;
  /** Every change the patient made to their plan, so a coordinator can see what moved and when. */
  planEdits?: PlanEdit[];
  /** When the patient asked for the plan to be redone; limits how often that runs. */
  replans?: string[];
  /** The signed-in account that opened this case, when its contact email is someone else's. */
  accountEmail?: string | null;
  /** The hospital or doctor page the patient asked from, when they did. */
  requested?: CaseRequest | null;
  /** When the patient ticked the consent box on the website form; null on a draft kept without it. */
  consentAt?: string | null;
  /** The case while the patient is still filling it in: what each file said, and their corrections. */
  intake?: IntakeDraft | null;
  /** The case as the patient confirmed it: what their reports say, and their results. */
  caseFile?: CaseFile | null;
  /** Hospital choice, hospital replies, acceptance and recovery (flow-rules.ts). */
  flow?: CaseFlow | null;
  /** Calls with the patient, the next one agreed, and reminders sent (queue-rules.ts). */
  desk?: DeskLog | null;
  /** When the files of an unfinished request without consent were removed. */
  reportsRemovedAt?: string | null;
};

export type IntakeDraft = {
  readings: FileReading[];
  edits: Partial<Record<CaseField, string>>;
  labEdits: Record<string, string>;
  /** The problem in the patient's own words, when they told us instead of (or as well as) uploading. */
  words: string | null;
  helper: { name: string; relation: string } | null;
  /** An email the patient left to finish later, and the hash of the link sent there. */
  resume?: { hash: string; expiresAt: string } | null;
  /** A code could not be sent to the number: the coordinator confirms it by hand. */
  codeFailed?: boolean;
  confirmedAt: string | null;
};

export type CaseRequest = {
  hospitalId: string | null;
  hospitalName: string | null;
  doctorId: string | null;
  doctorName: string | null;
};

/** One sentence for the planner and the coordinator: who the patient asked for. */
export const describeRequest = (request: CaseRequest | null | undefined): string | null =>
  request && (request.hospitalName || request.doctorName)
    ? [request.doctorName, request.hospitalName].filter(Boolean).join(" at ")
    : null;

export type PatientPreferences = {
  city?: string | null;
  travel?: string | null;
  companions?: number | null;
  /** Package lines the patient switched on (true) or off (false); kept across a re-plan. */
  packages?: Record<string, boolean>;
  /** Medical details added after the case opened, newest last. */
  notes?: { at: string; text: string }[];
  /** How the patient wants to be reached; the main one first. */
  channels?: import("./journey-rules").ContactChannel[];
  mainChannel?: import("./journey-rules").ContactChannel;
  /** Someone at home to call in an emergency. */
  homeContact?: { name: string; phone: string; relation: string | null } | null;
};

export type PlanEdit = { at: string; via: "voice" | "chat" | "portal" | "coordinator"; change: string };

/**
 * A case number a patient can read down a phone line: their country code and
 * five digits (UZ48213). It finds a case and nothing more — the plan page and
 * every account screen need a signed-in patient, so guessing a number shows
 * nobody anything.
 */
export function newReference(patient: { country?: string | null; phone?: string | null } = {}): string {
  return caseNumber(countryCodeFor(patient.country, patient.phone), () => crypto.randomInt(0, 100_000) / 100_000);
}

const isDuplicateKey = (error: unknown) => (error as { code?: number } | null)?.code === 11000;

/** How long the same submission counts as a repeat rather than a new request. */
export const RESUBMIT_WINDOW_MS = 10 * 60_000;

/**
 * Who sent what: the contact, the channel and the words. Two submissions with
 * the same key inside the window are one request. Hashed, so the key holds no
 * patient detail.
 */
export function submissionKey(input: { patient: { phone?: string | null; email?: string | null; name?: string | null }; source?: string | null; statedNeed?: string | null; description?: string | null; status?: string | null }): string {
  const who = (input.patient.phone ?? "").replace(/\D/g, "").slice(-10) || (input.patient.email ?? "").trim().toLowerCase() || (input.patient.name ?? "").trim().toLowerCase();
  const what = `${input.statedNeed ?? ""}|${(input.description ?? "").replace(/\s+/g, " ").trim().toLowerCase()}`;
  return crypto.createHash("sha256").update(`${who}|${input.source ?? ""}|${input.status === "draft" ? "draft" : "case"}|${what}`).digest("hex").slice(0, 32);
}

/** A case; `duplicate` when it was opened moments ago by the very same submission. */
export type OpenedCase = PatientCase & { duplicate?: true };

export async function createCase(
  input: Omit<PatientCase, "_id" | "createdAt" | "updatedAt" | "plan" | "planError" | "status"> & {
    status?: CaseStatus;
  },
): Promise<OpenedCase> {
  const now = new Date().toISOString();
  const record: PatientCase = {
    _id: newReference(input.patient),
    status: input.status ?? "new",
    createdAt: now,
    updatedAt: now,
    locale: input.locale,
    patient: input.patient,
    statedNeed: input.statedNeed,
    intakeRoute: input.intakeRoute,
    description: input.description,
    answers: input.answers,
    reports: input.reports,
    plan: null,
    planError: null,
    source: input.source,
    referredBy: input.referredBy,
    ...(input.requested ? { requested: input.requested } : {}),
    // Always written, so a draft kept without consent can be told from an older one that never recorded it.
    consentAt: input.consentAt ?? null,
  };
  const db = await getDb();
  // The same request twice in a row (a double tap, a phone retrying on a weak
  // signal, Back and send again) opens one case, not two: the second gets the first.
  const key = submissionKey(input);
  const submits = db.collection<{ _id: string; reference: string; at: Date }>("case_submits");
  const claimed = await submits.insertOne({ _id: key, reference: record._id, at: new Date() }).then(
    () => true,
    (error) => (isDuplicateKey(error) ? false : Promise.reject(error)),
  );
  if (!claimed) {
    const earlier = await submits.findOne({ _id: key });
    const first = earlier && Date.now() - new Date(earlier.at).getTime() < RESUBMIT_WINDOW_MS ? await db.collection<PatientCase>("cases").findOne({ _id: earlier.reference }) : null;
    if (first) return { ...first, duplicate: true };
    // Too old (or its case was deleted): this is a new request after all.
    await submits.replaceOne({ _id: key }, { reference: record._id, at: new Date() });
  }
  await submits.createIndex({ at: 1 }, { expireAfterSeconds: Math.ceil(RESUBMIT_WINDOW_MS / 1000), name: "at_ttl" }).catch(() => undefined);
  const drawn = record._id;
  await insertCase(record);
  // The number was drawn again after a clash: the repeat guard points at the one that stuck.
  if (record._id !== drawn) await submits.updateOne({ _id: key }, { $set: { reference: record._id } }).catch(() => undefined);
  return record;
}

/** Stores a new case. Five digits per country: on the rare clash, draw its number again. */
async function insertCase(record: PatientCase): Promise<void> {
  const db = await getDb();
  for (let attempt = 0; ; attempt++) {
    try {
      await db.collection<PatientCase>("cases").insertOne(record);
      return;
    } catch (error) {
      if (!isDuplicateKey(error) || attempt >= 20) throw error;
      record._id = newReference(record.patient);
    }
  }
}

/**
 * An empty draft for a patient who has just agreed and is about to send their
 * reports. It goes past the repeat guard on purpose: that guard tells two
 * requests apart by who sent them, and nothing is known about anyone yet.
 */
export async function createIntakeDraft(input: { locale: string; country: string; consentAt: string | null; requested?: CaseRequest | null }): Promise<PatientCase> {
  const now = new Date().toISOString();
  const patient = { name: "", phone: "", country: input.country, email: null };
  const record: PatientCase = {
    _id: newReference(patient),
    status: "draft",
    createdAt: now,
    updatedAt: now,
    locale: input.locale,
    patient,
    statedNeed: null,
    intakeRoute: "reports",
    description: null,
    answers: null,
    reports: [],
    plan: null,
    planError: null,
    source: "website",
    referredBy: null,
    ...(input.requested ? { requested: input.requested } : {}),
    consentAt: input.consentAt,
    intake: { readings: [], edits: {}, labEdits: {}, words: null, helper: null, confirmedAt: null },
  };
  await insertCase(record);
  return record;
}

export async function savePlan(reference: string, plan: Plan): Promise<void> {
  const db = await getDb();
  await db.collection<PatientCase>("cases").updateOne(
    { _id: reference },
    { $set: { plan, planAt: new Date().toISOString(), planError: null, status: "planned", updatedAt: new Date().toISOString() } },
  );
}

export async function savePlanFailure(reference: string, message: string): Promise<void> {
  const db = await getDb();
  await db.collection<PatientCase>("cases").updateOne(
    { _id: reference },
    { $set: { planError: message, status: "plan-failed", updatedAt: new Date().toISOString() } },
  );
}

export async function getCase(reference: string): Promise<PatientCase | null> {
  const db = await getDb();
  const record = await db.collection<PatientCase>("cases").findOne({ _id: reference });
  return record ? settleStuckPlan(record) : null;
}

/** A plan takes about a minute; one still "planning" after this was lost (a restart, a redeploy, a sleeping server). */
export const PLANNING_TIMEOUT_MS = 5 * 60_000;

/** When the current planning run began: the last re-plan request, or the case's opening. */
export const planningStartedAt = (record: Pick<PatientCase, "createdAt" | "replans">): number =>
  Math.max(Date.parse(record.createdAt) || 0, ...(record.replans ?? []).map((at) => Date.parse(at) || 0));

/**
 * Plans run in the web process after the response. If that process stopped
 * mid-plan, nothing would ever finish the case, and the patient's page would
 * wait forever. Whoever reads such a case first settles it: back to the
 * earlier plan if there was one, otherwise handed to a coordinator — and the
 * team is told, once (the update only matches while the case is still stuck).
 */
export async function settleStuckPlan(record: PatientCase): Promise<PatientCase> {
  if (record.status !== "planning" || Date.now() - planningStartedAt(record) < PLANNING_TIMEOUT_MS) return record;
  const now = new Date().toISOString();
  const settled: Partial<PatientCase> = record.plan
    ? { status: "planned", updatedAt: now }
    : { status: "plan-failed", planError: "The automatic plan did not finish. A coordinator is preparing it by hand.", updatedAt: now };
  const db = await getDb();
  const result = await db
    .collection<PatientCase>("cases")
    .updateOne({ _id: record._id, status: "planning" }, { $set: settled })
    .catch(() => null);
  if (result?.modifiedCount) {
    const { alertTeam } = await import("./team-alerts");
    await alertTeam(
      record._id,
      record.plan ? "A re-plan did not finish; the earlier plan is showing again." : "The automatic plan did not finish — please prepare it by hand.",
    ).catch(() => undefined);
  }
  return { ...record, ...settled };
}

/** Candidates whose stored number ends like this one; callers confirm each with phonesMatch. */
const tailPattern = (digits: string) => `${digits.slice(-MIN_PHONE_DIGITS).split("").join("[^0-9]*")}$`;

/**
 * A patient's own cases: those where this is the patient's number. A family
 * member's number never finds a case here — family see a case only through
 * the patient's invite (familyCasesFor).
 */
export async function casesForPhone(digits: string, limit = 20): Promise<PatientCase[]> {
  if (digits.replace(/\D/g, "").length < MIN_PHONE_DIGITS) return [];
  const db = await getDb();
  const found = await db
    .collection<PatientCase>("cases")
    // A draft is not the patient's until they sign in or confirm a code (activateDraft).
    .find({ "patient.phone": { $regex: tailPattern(digits) }, status: { $ne: "draft" } } as never)
    .sort({ createdAt: -1 })
    .limit(limit * 2)
    .toArray();
  return settleAll(found.filter((record) => phonesMatch(record.patient.phone, digits)).slice(0, limit));
}

/** Lists of cases settle any lost plan too, so the account never shows "drafting" for ever. */
const settleAll = (records: PatientCase[]) => Promise.all(records.map((record) => (record.status === "planning" ? settleStuckPlan(record) : record)));

/** Cases where the patient invited this person as family, with something to see. */
export async function familyCasesFor(identity: { kind: "phone"; digits: string } | { kind: "email"; email: string }, limit = 20): Promise<PatientCase[]> {
  const db = await getDb();
  const email = identity.kind === "email" ? emailMatcher(identity.email) : null;
  const phone = identity.kind === "phone" && identity.digits.replace(/\D/g, "").length >= MIN_PHONE_DIGITS ? new RegExp(tailPattern(identity.digits)) : null;
  if (!email && !phone) return [];
  // A plain field match, then the member checked here: the same person must also have been given something to see.
  const filter = email ? { "family.email": email } : { "family.phone": phone };
  const found = await db.collection<PatientCase & { family?: { email?: string | null; phone?: string | null; access?: string[] }[] }>("cases")
    .find(filter as never).sort({ createdAt: -1 }).limit(limit * 3).toArray();
  return found
    .filter((record) => (record.family ?? []).some((member) => (member.access?.length ?? 0) > 0 && (email ? email.test(member.email ?? "") : phone!.test(member.phone ?? ""))))
    .slice(0, limit);
}

/** The whole address, ignoring case: older cases kept it as typed ("Name@Gmail.com"). */
export const emailMatcher = (email: string) =>
  new RegExp(`^${email.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");

/** A patient's own cases, found by the email they gave us or the account that opened them. */
export async function casesForEmail(email: string, limit = 20): Promise<PatientCase[]> {
  const db = await getDb();
  const address = emailMatcher(email);
  const found = await db
    .collection<PatientCase>("cases")
    .find({ $or: [{ "patient.email": address }, { accountEmail: address }], status: { $ne: "draft" } } as never)
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();
  return settleAll(found);
}

/** Ties a case to the signed-in account that opened it. */
export async function linkCaseToAccount(reference: string, email: string): Promise<void> {
  const db = await getDb();
  await db.collection<PatientCase>("cases").updateOne({ _id: reference }, { $set: { accountEmail: email.toLowerCase() } });
}

/** The cases one partner doctor has referred, newest first. */
export async function casesReferredBy(partnerUserId: string, limit = 50): Promise<PatientCase[]> {
  const db = await getDb();
  return db
    .collection<PatientCase>("cases")
    .find({ referredBy: partnerUserId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();
}

/** Records a patient's preference on their case, with a line in the edit history. */
export async function setPreference(
  reference: string,
  field: "city" | "travel" | "companions",
  value: string | number | null,
  edit: PlanEdit,
): Promise<void> {
  const db = await getDb();
  await db.collection<PatientCase>("cases").updateOne(
    { _id: reference },
    {
      $set: { [`preferences.${field}`]: value, updatedAt: edit.at },
      $push: { planEdits: edit },
    },
  );
}

/** Adds or removes one package line the patient chose for themselves. */
export async function editPackage(
  reference: string,
  service: string,
  include: boolean,
  edit: PlanEdit,
): Promise<boolean> {
  const db = await getDb();
  const result = await db.collection<PatientCase>("cases").updateOne(
    { _id: reference, plan: { $ne: null } },
    {
      ...(include
        ? { $addToSet: { "plan.suggestedPackage": service } }
        : { $pull: { "plan.suggestedPackage": service } }),
      $set: { [`preferences.packages.${service}`]: include, updatedAt: edit.at },
      $push: { planEdits: edit },
    } as never,
  );
  return result.matchedCount > 0;
}

/** New medical details from the patient, kept beside the original description. */
export async function addPatientNote(reference: string, text: string, edit: PlanEdit): Promise<void> {
  const db = await getDb();
  await db.collection<PatientCase>("cases").updateOne(
    { _id: reference },
    {
      $push: { "preferences.notes": { at: edit.at, text: text.slice(0, 2000) }, planEdits: edit },
      $set: { updatedAt: edit.at },
    } as never,
  );
}

export async function setPatientEmail(reference: string, email: string, edit: PlanEdit): Promise<void> {
  const db = await getDb();
  await db.collection<PatientCase>("cases").updateOne(
    { _id: reference },
    { $set: { "patient.email": email.toLowerCase(), updatedAt: edit.at }, $push: { planEdits: edit } },
  );
}
