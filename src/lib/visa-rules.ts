/**
 * The medical visa, step by step, when Shifain files it for the patient.
 * Pure rules, no database: tested in scripts/test/visa.test.mts.
 *
 * What India's e-Medical visa needs (Indian missions' published checklists):
 * the applicant's details as in the passport, the passport bio page (valid at
 * least six months), a recent photo on a white background, medical reports,
 * and a letter from the Indian hospital on its letterhead naming the patient,
 * the passport and the treatment dates (attendants named too). Shifain then
 * files the application online and the e-visa comes back by email.
 *
 * Each step has an owner, and the first step not done says whose turn it is:
 *
 *   patient      details, passport, photo, reports (and attendants' passports)
 *   hospital     the doctor's invitation / approval letter
 *   coordinator  checks everything, files the application, uploads the e-visa
 *
 * When the turn moves, the next owner is told (handoffs below).
 */

export const VISA_STEPS = ["details", "passport", "photo", "reports", "attendants", "letter", "review", "filed", "granted"] as const;
export type VisaStep = (typeof VISA_STEPS)[number];
export type VisaOwner = "patient" | "hospital" | "coordinator";

export const STEP_OWNER: Record<VisaStep, VisaOwner> = {
  details: "patient",
  passport: "patient",
  photo: "patient",
  reports: "patient",
  attendants: "patient",
  letter: "hospital",
  review: "coordinator",
  filed: "coordinator",
  granted: "coordinator",
};

export type StepStatus = "pending" | "done" | "rejected";
export type StepState = { status: StepStatus; fileId: string | null; note: string | null; at: string | null; by: string | null };

/** What the application form asks, as in the passport. */
export type VisaDetails = {
  fullName: string;
  dateOfBirth: string;
  placeOfBirth: string;
  nationality: string;
  passportNumber: string;
  passportIssued: string;
  passportExpires: string;
  passportPlace: string;
  homeAddress: string;
  fatherName: string;
  motherName: string;
  maritalStatus: string;
  profession: string;
  arrivalDate: string;
  arrivalPort: string;
};

export const DETAIL_FIELDS = [
  "fullName",
  "dateOfBirth",
  "placeOfBirth",
  "nationality",
  "passportNumber",
  "passportIssued",
  "passportExpires",
  "passportPlace",
  "homeAddress",
  "fatherName",
  "motherName",
  "maritalStatus",
  "profession",
  "arrivalDate",
  "arrivalPort",
] as const satisfies readonly (keyof VisaDetails)[];

export const DATE_FIELDS: readonly (keyof VisaDetails)[] = ["dateOfBirth", "passportIssued", "passportExpires", "arrivalDate"];

/** The choices the e-Visa form offers for marital status (stored in English, as the form wants it). */
export const MARITAL_STATUSES = ["Single", "Married", "Divorced", "Widowed", "Separated"] as const;

/** The details form in sections, each opened and closed on its own. */
export const DETAIL_GROUPS = {
  personal: ["fullName", "dateOfBirth", "placeOfBirth", "nationality", "maritalStatus", "profession"],
  passport: ["passportNumber", "passportIssued", "passportExpires", "passportPlace"],
  family: ["homeAddress", "fatherName", "motherName"],
  travel: ["arrivalDate", "arrivalPort"],
} as const satisfies Record<string, readonly (typeof DETAIL_FIELDS)[number][]>;

/** The documents the patient uploads for the visa. */
export const PATIENT_UPLOAD_STEPS: readonly VisaStep[] = ["passport", "photo", "reports", "attendants"];

/** Every step the patient owes is in: the details and each document. */
export const patientPartDone = (visa: VisaFile): boolean =>
  stepsFor(visa)
    .filter((step) => STEP_OWNER[step] === "patient")
    .every((step) => stateOf(visa, step).status === "done");

/**
 * How the patient's visa is handled, once they have said:
 *   apply   Shifain files the e-Medical visa (the checklist below)
 *   own     they already have a visa and upload it
 *   exempt  they confirmed none is needed (only offered where India asks none)
 */
export const VISA_ROUTES = ["apply", "own", "exempt"] as const;
export type VisaRoute = (typeof VISA_ROUTES)[number];

/** A visa the patient already holds, as they typed it (the file itself is on the case). */
export type OwnVisa = { number: string; validUntil: string; fileId: string | null };

export type VisaFile = {
  needed: boolean;
  /** The patient's choice; null until they make it. */
  route?: VisaRoute | null;
  own?: OwnVisa | null;
  details: VisaDetails | null;
  steps: Partial<Record<VisaStep, StepState>>;
  /** The e-visa application number, once filed. */
  applicationId: string | null;
  /** Companions travelling with the patient, who each need an attendant visa. */
  attendants: number;
  updatedAt: string | null;
};

export const emptyVisa = (needed = false, attendants = 0): VisaFile => ({ needed, details: null, steps: {}, applicationId: null, attendants, updatedAt: null });

/** The steps that apply: the attendants' step only when someone travels with the patient. */
export function stepsFor(visa: Pick<VisaFile, "attendants">): VisaStep[] {
  return VISA_STEPS.filter((step) => step !== "attendants" || visa.attendants > 0);
}

export const stateOf = (visa: VisaFile, step: VisaStep): StepState => visa.steps[step] ?? { status: "pending", fileId: null, note: null, at: null, by: null };

/**
 * Whose turn it is: the owner of the first step not done. Patient steps are
 * done in any order, but the hospital is asked only once all of them are in,
 * and the coordinator only after the letter. Null when the visa is granted.
 */
export function whoseTurn(visa: VisaFile): { owner: VisaOwner; step: VisaStep } | null {
  for (const step of stepsFor(visa)) {
    if (stateOf(visa, step).status !== "done") return { owner: STEP_OWNER[step], step };
  }
  return null;
}

/** Progress for the checklist header: done of total. */
export function progress(visa: VisaFile): { done: number; total: number } {
  const steps = stepsFor(visa);
  return { done: steps.filter((step) => stateOf(visa, step).status === "done").length, total: steps.length };
}

export type Handoff = { to: VisaOwner | "patient-rejected" | "patient-granted"; step: VisaStep | null };

/**
 * Who to tell after a change: when the turn moves to someone new, that owner
 * (the hospital's turn also tells the coordinator, who follows it up); when a
 * document is sent back, the patient; when the e-visa arrives, the patient.
 */
export function handoffs(before: VisaFile, after: VisaFile): Handoff[] {
  const out: Handoff[] = [];
  const was = whoseTurn(before);
  const now = whoseTurn(after);
  if (now && now.owner !== "patient" && (!was || was.owner !== now.owner)) {
    out.push({ to: now.owner, step: now.step });
    if (now.owner === "hospital") out.push({ to: "coordinator", step: now.step });
  }
  for (const step of stepsFor(after)) {
    if (stateOf(after, step).status === "rejected" && stateOf(before, step).status !== "rejected") out.push({ to: "patient-rejected", step });
  }
  if (!now && was) out.push({ to: "patient-granted", step: "granted" });
  return out;
}

/** Problems with the details, by field: missing, not a date, a passport that runs out too soon. */
export function detailProblems(details: Partial<VisaDetails>, today: string): Partial<Record<keyof VisaDetails, "missing" | "date" | "expiry">> {
  const problems: Partial<Record<keyof VisaDetails, "missing" | "date" | "expiry">> = {};
  for (const field of DETAIL_FIELDS) {
    const value = (details[field] ?? "").trim();
    if (!value) problems[field] = "missing";
    else if (DATE_FIELDS.includes(field) && !/^\d{4}-\d{2}-\d{2}$/.test(value)) problems[field] = "date";
  }
  // The passport must be valid for six months after arrival (or after today, before dates are known).
  if (!problems.passportExpires && details.passportExpires) {
    const from = details.arrivalDate && /^\d{4}-\d{2}-\d{2}$/.test(details.arrivalDate) ? details.arrivalDate : today;
    const limit = new Date(`${from}T00:00:00Z`);
    limit.setUTCMonth(limit.getUTCMonth() + 6);
    if (details.passportExpires < limit.toISOString().slice(0, 10)) problems.passportExpires = "expiry";
  }
  return problems;
}

// ---------------------------------------------------------------- who needs a visa at all

/**
 * Countries whose citizens enter India without a visa (Visa policy of India;
 * MEA, and the India–Maldives visa facilitation agreement of 2018). Treatment
 * longer than the stay allowed still needs a medical visa, so the patient
 * confirms rather than us deciding for them.
 */
export const VISA_FREE: Record<string, { stay: string }> = {
  Nepal: { stay: "no limit" },
  Bhutan: { stay: "no limit" },
  Maldives: { stay: "up to 90 days in any 180" },
};

/** "domestic": already in India, no visa at all; "visa-free": none needed, the patient confirms; "visa": a visa is needed. */
export type VisaRequirement = "domestic" | "visa-free" | "visa";

export const isIndia = (country: string | null | undefined) => /^\s*(india|bharat|hindiston|индия)\s*$/i.test(country ?? "");

export function visaRequirement(country: string | null | undefined): VisaRequirement {
  if (isIndia(country)) return "domestic";
  const name = (country ?? "").trim().toLowerCase();
  return Object.keys(VISA_FREE).some((free) => free.toLowerCase() === name) ? "visa-free" : "visa";
}

type VisaRecord = {
  patient?: { country?: string | null } | null;
  preferences?: { packages?: Record<string, boolean> } | null;
  plan?: { suggestedPackage?: string[] } | null;
  visa?: Pick<VisaFile, "route"> | null;
};

/** Whether the patient kept "medical visa support" (Shifain files it) in their plan. */
export function visaSupportChosen(record: VisaRecord): boolean {
  const chosen = record.preferences?.packages?.["visa-support"];
  if (typeof chosen === "boolean") return chosen;
  return Boolean(record.plan?.suggestedPackage?.includes("visa-support"));
}

/** The case's visa file, with what the case already shows filled in (reports sent, companions). */
export function visaFileOf(record: VisaRecord & { createdAt?: string; preferences?: { companions?: number | null } | null; reports?: { kind?: string }[] | null; visa?: Partial<VisaFile> | null }): VisaFile {
  const companions = typeof record.preferences?.companions === "number" ? Math.max(0, Math.min(2, record.preferences.companions)) : 0;
  const stored: VisaFile = { ...emptyVisa(false, companions), ...(record.visa ?? {}) };
  // Whether there is a visa step at all comes from where the patient travels from (none for India).
  const visa: VisaFile = { ...stored, needed: visaNeeded(record), route: stored.route ?? null, own: stored.own ?? null, attendants: stored.attendants ?? companions };
  // Reports sent with the case count: the patient does not upload them twice.
  const hasReports = (record.reports ?? []).some((item) => (item.kind ?? "report") === "report");
  if (hasReports && stateOf(visa, "reports").status === "pending") {
    visa.steps = { ...visa.steps, reports: { status: "done", fileId: null, note: "Sent with the case", at: record.createdAt ?? null, by: "patient" } };
  }
  return visa;
}

/** Whether there is a visa step for this patient at all: never for a patient in India. */
export function visaNeeded(record: VisaRecord): boolean {
  return visaRequirement(record.patient?.country) !== "domestic";
}

/**
 * Where the patient stands on the visa:
 *   none      in India: no visa step
 *   confirm   a visa-free country: confirm none is needed, or pick a way to get one
 *   choose    a visa is needed: apply through Shifain, or upload one already held
 *   apply     Shifain files it (the checklist)
 *   own       they upload their own visa
 *   exempt    confirmed: no visa needed
 * With visa support in the plan and nothing chosen yet, Shifain applies (the
 * patient can still switch to uploading their own).
 */
export type VisaPath = "none" | "confirm" | "choose" | VisaRoute;

export function visaPath(record: VisaRecord): VisaPath {
  const requirement = visaRequirement(record.patient?.country);
  if (requirement === "domestic") return "none";
  const route = record.visa?.route ?? null;
  if (route === "exempt") return requirement === "visa-free" ? "exempt" : "choose";
  if (route) return route;
  if (requirement === "visa-free") return "confirm";
  return visaSupportChosen(record) ? "apply" : "choose";
}

/** The routes a patient may pick: "no visa needed" only where India asks none. */
export function routesFor(country: string | null | undefined): VisaRoute[] {
  const requirement = visaRequirement(country);
  if (requirement === "domestic") return [];
  return requirement === "visa-free" ? ["exempt", "apply", "own"] : ["apply", "own"];
}

/** Problems with a visa the patient already holds: its expiry must be a date, after today. */
export function ownVisaProblems(own: { number: string; validUntil: string }, today: string): ("number" | "date" | "expired")[] {
  const out: ("number" | "date" | "expired")[] = [];
  if (!own.number.trim()) out.push("number");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(own.validUntil)) out.push("date");
  else if (own.validUntil <= today) out.push("expired");
  return out;
}

/** A planner suggestion fitted to where the patient lives: no visa support for someone already in India. */
export function fitPackagesToCountry<T extends string>(packages: T[], country: string | null | undefined): T[] {
  return isIndia(country) ? packages.filter((item) => item !== "visa-support") : packages;
}
