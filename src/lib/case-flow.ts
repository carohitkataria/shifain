import "server-only";
import { after } from "next/server";
import { loadGrounding } from "./catalogue";
import { createCase, describeRequest, getCase, savePlan, savePlanFailure, type CaseRequest, type CaseSource, type CaseStatus, type PatientCase } from "./cases";
import { getDb } from "./db";
import { generatePlan, PLAN_PACKAGE_OPTIONS, type Plan } from "./ai/plan";
import { fitPackagesToCountry } from "./visa-rules";
import { listReports, readReport, storeReports } from "./reports";
import { getSettings } from "./settings";
import { notifyOps } from "./mailer";
import { notifyCase, sendCaseUpdate } from "./telegram-notify";
import { alertTeam, tellNewCase } from "./team-alerts";
import { creditEarlierReferral } from "./referrals";
import { phonesMatch } from "./access-rules";
import type { Intake } from "./intake";
import type { Locale } from "./i18n";

/**
 * Opens a case and starts the plan behind it.
 *
 * The plan takes about a minute, so it runs after the response has gone: the
 * patient gets their page immediately and it fills itself in. A failure is
 * recorded on the case rather than thrown, because a patient who has told us
 * about their illness must never be dropped on the floor.
 *
 * With status "draft" the case is only kept: its files are stored, but no
 * plan is made and nobody is told, until activateDraft (the patient signed in
 * or confirmed a code for the phone or email they gave).
 */
export async function openCase(input: {
  locale: Locale;
  patient: { name: string; phone: string; country: string; email: string | null };
  intake: Intake;
  source: CaseSource;
  /** A partner user id, only when the partner is known at intake time. */
  referredBy: string | null;
  status?: CaseStatus;
  /** The hospital or doctor page the patient asked from. */
  requested?: CaseRequest | null;
  /** When the patient agreed to us keeping their details (the website form's consent box). */
  consentAt?: string | null;
}): Promise<PatientCase> {
  const { intake } = input;
  const draft = input.status === "draft";

  const record = await createCase({
    status: input.status ?? "planning",
    locale: input.locale,
    patient: input.patient,
    statedNeed: intake.statedNeed || null,
    intakeRoute: intake.route,
    description: intake.description,
    answers: intake.answers as Record<string, string> | null,
    reports: intake.meta,
    source: input.source,
    referredBy: input.referredBy,
    requested: input.requested ?? null,
    ...(input.consentAt ? { consentAt: input.consentAt } : {}),
  });

  // The same submission a second time: the first already stored the files, told the team and started the plan.
  if (record.duplicate) return record;

  // A patient a partner doctor referred before is credited to that doctor (before any link cookie is read).
  if (!draft) await creditEarlierReferral(record);

  after(async () => {
    if (intake.uploads.length > 0) {
      await storeReports(record._id, intake.uploads).catch(async (error) => {
        // The plan matters more than the archive, so this never blocks it — but the case says so,
        // the patient is not told their files were kept, and the team hears about it.
        console.error("[shifain] could not store reports for", record._id, error);
        await (await getDb()).collection<PatientCase>("cases").updateOne({ _id: record._id }, { $set: { reportsNotStored: true } }).catch(() => undefined);
        if (!draft) await alertTeam(record._id, "The uploaded files could not be stored. Ask the patient to send them again.").catch(() => undefined);
      });
    }
    if (!draft) await announceAndPlan(record, intake.forPlanner);
  });

  return record;
}

/**
 * Opens a draft: the patient proved the phone or email on it (signed in, or
 * confirmed a code). From here it is an ordinary new case: the team is told,
 * the patient gets their receipt, and the plan is made from the stored files.
 * False when it is not a draft any more (already opened, or never was).
 */
export async function activateDraft(reference: string): Promise<boolean> {
  const db = await getDb();
  const now = new Date().toISOString();
  // A case the patient is still filling in opens only once they have confirmed what it says.
  const draft = await db.collection<PatientCase>("cases").findOne({ _id: reference }, { projection: { intake: 1 } });
  if (draft?.intake && !draft.intake.confirmedAt) return false;
  const claimed = await db.collection<PatientCase>("cases").findOneAndUpdate(
    { _id: reference, status: "draft" },
    { $set: { status: "planning", updatedAt: now } },
    { returnDocument: "after" },
  );
  const record = claimed ?? null;
  if (!record) return false;
  await creditEarlierReferral(record);
  after(async () => {
    const reports = [];
    for (const stored of await listReports(reference).catch(() => [])) {
      if (!/^(application\/pdf|image\/(png|jpeg|gif|webp))$/.test(stored.mediaType)) continue;
      const file = await readReport(reference, stored._id).catch(() => null);
      if (file) reports.push({ filename: file.filename, mediaType: file.mediaType, data: file.body.toString("base64") });
    }
    await announceAndPlan(record, reports);
  });
  return true;
}

/** Opens every draft on this number, now proved (a number Telegram vouched for). Returns how many opened. */
export async function activateDraftsForPhone(digits: string): Promise<number> {
  const tail = digits.replace(/\D/g, "").slice(-9);
  if (tail.length < 9) return 0;
  const db = await getDb();
  const drafts = await db
    .collection<PatientCase>("cases")
    .find({ status: "draft", "patient.phone": { $regex: `${tail.split("").join("[^0-9]*")}$` } } as never, { projection: { patient: 1 } })
    .limit(10)
    .toArray();
  let opened = 0;
  for (const draft of drafts) {
    if (phonesMatch(draft.patient.phone, digits) && (await activateDraft(draft._id).catch(() => false))) opened += 1;
  }
  return opened;
}

/**
 * Lays the patient's own package choices over a fresh plan (asking for an
 * update never undoes "no hotel, please"), and drops visa support for a
 * patient already in India.
 */
function fitPlan(plan: Plan, record: Pick<PatientCase, "patient" | "preferences">): void {
  for (const [service, include] of Object.entries(record.preferences?.packages ?? {})) {
    const has = plan.suggestedPackage.includes(service as never);
    if (include && !has && (PLAN_PACKAGE_OPTIONS as readonly string[]).includes(service)) plan.suggestedPackage.push(service as never);
    if (!include && has) plan.suggestedPackage = plan.suggestedPackage.filter((item) => item !== service);
  }
  plan.suggestedPackage = fitPackagesToCountry(plan.suggestedPackage, record.patient.country);
}

/** Tells the team and the patient a case opened, then makes its plan. Runs after the response. */
async function announceAndPlan(record: PatientCase, reports: Intake["forPlanner"]): Promise<void> {
  const settings = await getSettings();
  // The inbox learns a case arrived, not what is wrong with anybody.
  await notifyOps(settings.opsEmail, `New case ${record._id}`, [
    `A new case opened from ${record.patient.country}.`,
    `Reference: ${record._id}`,
    `Route: ${record.intakeRoute}`,
    `Came in through: ${record.source}${record.referredBy ? ` (partner ${record.referredBy})` : ""}`,
    "",
    "Open it in the console under Patient cases. Nothing clinical is in this email.",
  ]);
  if (!(record as { care?: { coordinatorId?: string | null } }).care?.coordinatorId) await tellNewCase(record._id, record.patient.country).catch(() => undefined);
  // The patient's own receipt, with the reference: by email (and Telegram, once linked).
  await notifyCase(record._id, { kind: "status", status: "received" }).catch(() => undefined);

  if (!settings.plannerEnabled) {
    // Turned off deliberately: the case stands, a coordinator plans it.
    await savePlanFailure(
      record._id,
      "Automatic planning is switched off. A coordinator is preparing this plan by hand.",
    ).catch(() => undefined);
    await alertTeam(record._id, "Automatic planning is switched off — this plan is to be prepared by hand.").catch(() => undefined);
    return;
  }

  try {
    const plan = await generatePlan(
      {
        statedNeed: record.statedNeed ?? "",
        country: record.patient.country,
        locale: record.locale as Locale,
        reports,
        description: record.description,
        answers: record.answers as Intake["answers"],
        requested: describeRequest(record.requested),
      },
      await loadGrounding(),
    );
    // A day out is offered at all only while the site is offering them.
    if (!settings.offerTourism) plan.leisureSuitable = false;
    // Choices the patient made while the plan was being written (their trip draft, a visa route) win.
    const fresh = await getCase(record._id).catch(() => null);
    fitPlan(plan, fresh ?? record);
    await savePlan(record._id, plan);
    await sendCaseUpdate(record._id, "planned", record.patient.phone).catch(() => undefined);
  } catch (error) {
    console.error("[shifain] could not plan case", record._id, error);
    await savePlanFailure(
      record._id,
      error instanceof Error ? error.message : "The planner did not complete.",
    ).catch(() => undefined);
    // The patient's page says a coordinator has it; make sure one does.
    await alertTeam(record._id, "The automatic plan failed — please prepare it by hand.").catch(() => undefined);
  }
}

/** How many times a patient may ask for a fresh plan in a day. Each one is an AI call. */
export const REPLANS_PER_DAY = 2;

export type ReplanResult = "started" | "busy" | "limit" | "missing" | "off";

/**
 * Plans a case again with what the patient has added since — new symptoms,
 * results, a preferred city. Their own package choices are laid back over
 * the new plan, so asking for an update never undoes "no hotel, please".
 */
export async function replanCase(reference: string, { force = false }: { force?: boolean } = {}): Promise<ReplanResult> {
  const record = await getCase(reference);
  if (!record) return "missing";
  if (record.status === "planning") return "busy";

  const settings = await getSettings();
  if (!settings.plannerEnabled) return "off";

  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const recent = (record.replans ?? []).filter((at) => Date.parse(at) > dayAgo);
  // The daily cap protects against a patient's repeated taps; a coordinator retrying a failed plan is not that.
  if (!force && recent.length >= REPLANS_PER_DAY) return "limit";

  const now = new Date().toISOString();
  const db = await getDb();
  const claimed = await db.collection<PatientCase>("cases").updateOne(
    { _id: reference, status: { $ne: "planning" } },
    { $set: { status: "planning", planError: null, updatedAt: now }, $push: { replans: now } },
  );
  if (claimed.modifiedCount === 0) return "busy";

  after(async () => {
    try {
      const prefs = record.preferences ?? {};
      const added = (prefs.notes ?? []).map((note) => `Update from the patient (${note.at.slice(0, 10)}): ${note.text}`);
      const wishes = [
        prefs.city ? `The patient would prefer treatment in ${prefs.city}.` : null,
        prefs.travel ? `They would like to travel ${prefs.travel}.` : null,
        typeof prefs.companions === "number" ? `Travelling companions: ${prefs.companions}.` : null,
      ].filter(Boolean) as string[];

      const reports = [];
      for (const stored of await listReports(reference).catch(() => [])) {
        if (!/^(application\/pdf|image\/(png|jpeg|gif|webp))$/.test(stored.mediaType)) continue;
        const file = await readReport(reference, stored._id).catch(() => null);
        if (file) reports.push({ filename: file.filename, mediaType: file.mediaType, data: file.body.toString("base64") });
      }

      const plan = await generatePlan(
        {
          statedNeed: record.statedNeed ?? "",
          country: record.patient.country,
          locale: record.locale as Locale,
          reports,
          description: [record.description, ...added, ...wishes].filter(Boolean).join("\n\n") || null,
          answers: record.answers,
          requested: describeRequest(record.requested),
        },
        await loadGrounding(),
      );
      if (!settings.offerTourism) plan.leisureSuitable = false;
      fitPlan(plan, record);
      await savePlan(reference, plan);
      await sendCaseUpdate(reference, "planned", record.patient.phone).catch(() => undefined);
    } catch (error) {
      console.error("[shifain] could not re-plan case", reference, error);
      // The earlier plan is still on the case; put it back in front of the patient.
      await db
        .collection<PatientCase>("cases")
        .updateOne(
          { _id: reference },
          record.plan
            ? { $set: { status: record.status, updatedAt: new Date().toISOString() } }
            : { $set: { status: "plan-failed", planError: "The planner did not complete." } },
        )
        .catch(() => undefined);
      if (!record.plan) await alertTeam(reference, "Re-planning failed and there is no earlier plan — please prepare it by hand.").catch(() => undefined);
    }
  });

  return "started";
}
