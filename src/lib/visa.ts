import "server-only";
import crypto from "node:crypto";
import { getDb } from "./db";
import { getCase } from "./cases";
import { addCaseFiles, addTask, careContext, sendPortalMessage, type JourneyCase } from "./journey";
import { getSettings } from "./settings";
import { send } from "./mailer";
import { opsEmailHtml, siteBase } from "./ops-links";
import { emptyVisa, handoffs, progress, stateOf, stepsFor, visaNeeded, visaPath, whoseTurn, type StepState, type VisaDetails, type VisaFile, type VisaPath, type VisaRoute, type VisaStep } from "./visa-rules";
import type { PlanEdit } from "./cases";

/**
 * The visa file on a case: read it, change it, and tell whoever's turn it is
 * next. The order of steps and who is told are in visa-rules.ts.
 */

type VisaCase = JourneyCase & { visa?: VisaFile };
const LETTER_TOKENS = "visa_letter_tokens";
const LETTER_DAYS = 30;

const now = () => new Date().toISOString();

/** The case's visa file, with what the case already shows filled in (reports sent, companions). */
export function visaOf(record: VisaCase): VisaFile {
  const companions = typeof record.preferences?.companions === "number" ? Math.max(0, Math.min(2, record.preferences.companions)) : 0;
  const stored = record.visa ?? emptyVisa(false, companions);
  // Whether there is a visa step at all comes from where the patient travels from (none for India).
  const visa: VisaFile = { ...stored, needed: visaNeeded(record), route: stored.route ?? null, own: stored.own ?? null, attendants: stored.attendants ?? companions };
  // Reports sent with the case count: the patient does not upload them twice.
  const hasReports = (record.reports ?? []).some((item) => (item.kind ?? "report") === "report");
  if (hasReports && stateOf(visa, "reports").status === "pending") {
    visa.steps = { ...visa.steps, reports: { status: "done", fileId: null, note: "Sent with the case", at: record.createdAt, by: "patient" } };
  }
  return visa;
}

/** Where the patient stands on the visa (visa-rules.ts visaPath). */
export const visaPathOf = (record: VisaCase): VisaPath => visaPath(record);

/** Progress for a summary line: the checklist when Shifain applies, one item otherwise; null when there is no visa step. */
export function visaProgress(record: VisaCase): { done: number; total: number } | null {
  const path = visaPath(record);
  if (path === "none") return null;
  if (path === "apply") return progress(visaOf(record));
  if (path === "exempt") return { done: 1, total: 1 };
  if (path === "own") return { done: record.visa?.own?.fileId ? 1 : 0, total: 1 };
  return { done: 0, total: 1 };
}

export async function loadVisa(reference: string): Promise<{ record: VisaCase; visa: VisaFile } | null> {
  const record = (await getCase(reference).catch(() => null)) as VisaCase | null;
  return record ? { record, visa: visaOf(record) } : null;
}

/**
 * Applies a change to the visa file, saves it, and tells the next owner:
 * the hospital (with a secure upload link) and the coordinator when the
 * patient's documents are all in; the coordinator when the letter arrives;
 * the patient when a document is sent back or the e-visa is ready.
 */
export async function changeVisa(reference: string, change: (visa: VisaFile) => VisaFile, via: PlanEdit["via"], what: string): Promise<VisaFile | null> {
  const loaded = await loadVisa(reference);
  if (!loaded) return null;
  const before = loaded.visa;
  const after = { ...change(structuredClone(before)), updatedAt: now() };
  const db = await getDb();
  await db.collection<VisaCase>("cases").updateOne(
    { _id: reference },
    { $set: { visa: after, updatedAt: now() }, $push: { planEdits: { at: now(), via, change: `Visa: ${what}` } } } as never,
  );
  // The checklist's hand-offs apply only while Shifain is the one applying.
  if (visaPath({ ...loaded.record, visa: after }) === "apply") {
    await tellNext(loaded.record, before, after).catch((error) => console.error("[shifain] visa hand-off failed", reference, error));
  }
  return after;
}

/**
 * The patient's choice: Shifain applies, they upload their own visa, or (from
 * a visa-free country) none is needed. "Apply" turns visa support on in the
 * plan; the other two turn it off. The coordinator hears of every choice.
 */
export async function chooseRoute(reference: string, route: VisaRoute): Promise<boolean> {
  const after = await changeVisa(reference, (visa) => ({ ...visa, route }), "portal", route === "apply" ? "apply through Shifain" : route === "own" ? "patient has their own visa" : "patient confirmed no visa is needed");
  if (!after) return false;
  const db = await getDb();
  await db.collection<VisaCase>("cases").updateOne({ _id: reference }, { $set: { "preferences.packages.visa-support": route === "apply" } } as never);
  // The plan's package too, once there is a plan (a plan still being written picks up the preference).
  await db
    .collection<VisaCase>("cases")
    .updateOne({ _id: reference, plan: { $ne: null } } as never, (route === "apply" ? { $addToSet: { "plan.suggestedPackage": "visa-support" } } : { $pull: { "plan.suggestedPackage": "visa-support" } }) as never);
  const loaded = await loadVisa(reference);
  if (loaded) {
    await tellCoordinator(
      loaded.record,
      route === "exempt" ? `Visa: patient confirmed none is needed — case ${reference}` : route === "own" ? `Visa: patient will upload their own — case ${reference}` : `Visa: patient asked us to apply — case ${reference}`,
      [
        route === "exempt"
          ? `${loaded.record.patient.name} (case ${reference}, from ${loaded.record.patient.country}) confirmed they do not need a visa for India.`
          : route === "own"
            ? `${loaded.record.patient.name} (case ${reference}) already has a visa and will upload it on their Visa page.`
            : `${loaded.record.patient.name} (case ${reference}) asked Shifain to apply for their e-Medical visa. Their checklist is open.`,
      ],
    ).catch(() => undefined);
  }
  return true;
}

/** The patient's own visa: the file goes on the case for the desk to verify; its number and expiry are kept with it. */
export async function uploadOwnVisa(reference: string, file: File, own: { number: string; validUntil: string }): Promise<boolean> {
  const added = await addCaseFiles(reference, [file], { source: "patient", kind: "document", docKey: "visa" }, "portal");
  if (!added.length) return false;
  await changeVisa(reference, (visa) => ({ ...visa, route: "own", own: { number: own.number, validUntil: own.validUntil, fileId: added[0].id ?? null } }), "portal", "own visa uploaded");
  const loaded = await loadVisa(reference);
  if (loaded) {
    await tellCoordinator(loaded.record, `Visa uploaded by the patient: case ${reference}`, [
      `${loaded.record.patient.name} uploaded their own visa (number ${own.number}, valid until ${own.validUntil}).`,
      "Please check it covers medical treatment and the dates, then mark the visa document verified.",
    ]).catch(() => undefined);
  }
  return true;
}

async function tellCoordinator(record: VisaCase, subject: string, lines: string[]): Promise<void> {
  const [ctx, settings] = await Promise.all([careContext(record), getSettings()]);
  const to = ctx.coordinator?.email || settings.opsEmail || process.env.OPS_EMAIL?.trim() || null;
  if (!to) return;
  const body = [...lines, "", `Open the case: ${siteBase()}/admin/cases?d=case&ref=${encodeURIComponent(record._id)}&tab=visa`];
  await send(to, subject, body.join("\n"), opsEmailHtml(body)).catch(() => false);
}

export const markStep = (step: VisaStep, state: Partial<StepState>, by: string) => (visa: VisaFile): VisaFile => ({
  ...visa,
  steps: { ...visa.steps, [step]: { ...stateOf(visa, step), note: null, ...state, at: now(), by } },
});

/** Stores an uploaded file on the case and marks the step done. */
export async function uploadForStep(reference: string, step: VisaStep, file: File, by: "patient" | "hospital" | "shifain", via: PlanEdit["via"]): Promise<boolean> {
  const added = await addCaseFiles(reference, [file], { source: by, kind: "document", docKey: step === "passport" ? "passport" : step === "letter" ? "invitation" : step === "granted" ? "visa" : undefined }, via);
  if (!added.length) return false;
  await changeVisa(reference, markStep(step, { status: "done", fileId: added[0].id ?? null }, by), via, `${step} uploaded`);
  return true;
}

export async function saveDetails(reference: string, details: VisaDetails, complete: boolean): Promise<void> {
  await changeVisa(
    reference,
    (visa) => ({ ...markStep("details", { status: complete ? "done" : "pending" }, "patient")(visa), details }),
    "portal",
    complete ? "details complete" : "details saved",
  );
}

// ---------------------------------------------------------------- the hospital's upload link

const hash = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

/** A new link for the hospital to upload the doctor's letter, valid for 30 days. */
export async function letterLink(reference: string, locale = "en"): Promise<string> {
  const token = crypto.randomBytes(24).toString("base64url");
  const db = await getDb();
  await db.collection(LETTER_TOKENS).insertOne({ _id: hash(token) as never, reference, createdAt: new Date(), expiresAt: new Date(Date.now() + LETTER_DAYS * 86_400_000) });
  return `${siteBase()}/${locale}/visa-letter/${token}`;
}

/** The case a hospital's upload link is for, while it is valid. */
export async function caseForLetterToken(token: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const db = await getDb();
  const row = await db.collection<{ _id: string; reference: string; expiresAt: Date }>(LETTER_TOKENS).findOne({ _id: hash(token) });
  return row && row.expiresAt.getTime() > Date.now() ? row.reference : null;
}

// ---------------------------------------------------------------- telling the next owner

const STEP_WORDS: Record<VisaStep, string> = {
  details: "the passport details",
  passport: "the passport bio page",
  photo: "the photo",
  reports: "the medical reports",
  attendants: "the attendants' passports",
  letter: "the hospital's letter",
  review: "the document check",
  filed: "the application",
  granted: "the e-visa",
};

async function tellNext(record: VisaCase, before: VisaFile, after: VisaFile): Promise<void> {
  const steps = handoffs(before, after);
  if (steps.length === 0) return;
  const [ctx, settings] = await Promise.all([careContext(record), getSettings()]);
  const ops = settings.opsEmail || process.env.OPS_EMAIL?.trim() || null;
  const coordinatorEmail = ctx.coordinator?.email || ops;
  const hospitalEmail = ctx.hospital?.internationalDesk?.email || null;
  const consoleLink = `${siteBase()}/admin/cases?d=case&ref=${encodeURIComponent(record._id)}&tab=visa`;
  const patientEmail = record.patient.email || record.accountEmail || null;
  const first = record.patient.name.split(/\s+/)[0] ?? "";

  for (const handoff of steps) {
    if (handoff.to === "hospital") {
      const link = await letterLink(record._id);
      const lines = [
        `Patient ${record.patient.name} (case ${record._id}) has sent every document for the medical visa.`,
        "Please upload the doctor's invitation letter on your letterhead: the patient's name, nationality and passport number, the treatment and the expected dates, and any attendant's name.",
        "",
        `Upload the letter: ${link}`,
        "",
        "The link works for 30 days. Nothing clinical is in this email.",
      ];
      if (hospitalEmail) await send(hospitalEmail, `Visa letter needed: case ${record._id}`, lines.join("\n"), opsEmailHtml(lines)).catch(() => false);
      else if (coordinatorEmail) {
        const note = ["There is no international desk email for this case's hospital. Send them this upload link yourself:", "", `Upload the letter: ${link}`];
        await send(coordinatorEmail, `Send the hospital its visa letter link: case ${record._id}`, note.join("\n"), opsEmailHtml(note)).catch(() => false);
      }
    }
    if (handoff.to === "coordinator") {
      const waiting = handoff.step === "letter" ? "the hospital's letter (they have been emailed an upload link; you can also upload it yourself)" : STEP_WORDS[handoff.step ?? "review"];
      const lines = [
        handoff.step === "letter"
          ? `All the patient's visa documents are in for case ${record._id}. It is now the hospital's turn.`
          : `It is your turn on the visa for case ${record._id}.`,
        `Waiting for: ${waiting}.`,
        "",
        `Open the case: ${consoleLink}`,
      ];
      if (coordinatorEmail) await send(coordinatorEmail, `Visa: case ${record._id} — ${handoff.step === "letter" ? "documents ready" : "your turn"}`, lines.join("\n"), opsEmailHtml(lines)).catch(() => false);
      if (handoff.step !== "letter") {
        await addTask(record._id, { title: handoff.step === "review" ? "Check the visa documents and the hospital letter" : handoff.step === "filed" ? "File the e-Medical visa application" : "Upload the e-visa", detail: null, due: null, owner: "desk", section: "visa" }, "coordinator");
      }
    }
    if (handoff.to === "patient-rejected" && handoff.step) {
      const note = stateOf(after, handoff.step).note;
      const text = `Hello ${first}. Please upload ${STEP_WORDS[handoff.step]} for your visa again${note ? `: ${note}` : "."} Open the Visa page in your account.`;
      await sendPortalMessage(record._id, { name: "Shifain", direction: "outbound" }, text).catch(() => undefined);
      if (patientEmail) await send(patientEmail, "Your visa: one document needs another look", text).catch(() => false);
    }
    if (handoff.to === "patient-granted") {
      const text = `Hello ${first}. Your e-Medical visa is ready. Download it from the Visa page in your account and carry a printed copy when you travel.`;
      await sendPortalMessage(record._id, { name: "Shifain", direction: "outbound" }, text).catch(() => undefined);
      if (patientEmail) await send(patientEmail, "Your e-Medical visa is ready", text).catch(() => false);
    }
  }
}

export { stepsFor, whoseTurn };
