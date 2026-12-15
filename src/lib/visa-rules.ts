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

export type VisaFile = {
  needed: boolean;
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

/** Whether the visa is Shifain's to file: the patient kept "medical visa support" in their plan. */
export function visaNeeded(record: { preferences?: { packages?: Record<string, boolean> } | null; plan?: { suggestedPackage?: string[] } | null }): boolean {
  const chosen = record.preferences?.packages?.["visa-support"];
  if (typeof chosen === "boolean") return chosen;
  return Boolean(record.plan?.suggestedPackage?.includes("visa-support"));
}
