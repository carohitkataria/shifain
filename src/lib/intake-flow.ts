import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "./db";
import { createIntakeDraft, linkCaseToAccount, type CaseRequest, type IntakeDraft, type PatientCase } from "./cases";
import {
  CASE_FIELDS,
  FIELD_LIMIT,
  IDENTITY_FIELDS,
  applyLabEdits,
  buildCaseFile,
  caseFileText,
  gapQuestions,
  type CaseField,
  type CaseFile,
  type FileReading,
  type GapField,
} from "./case-reader-rules";
import { readFileForCase, readWordsForCase } from "./ai/case-reader";
import { storeReports } from "./reports";
import { MAX_FILES, MAX_FILE_BYTES, MAX_TOTAL_BYTES } from "./intake";
import { sniffMediaType } from "./upload-guard";
import { currentPatient, ensurePhoneAccount, getPatientAccount, keyedHash, normalisePhone, safeEqual, startPatientSession } from "./patient-auth";
import { requestPhoneCode, verifyPhoneCode } from "./phone-codes";
import { MIN_PASSWORD, hashPassword } from "./password-hash";
import { mayOpenCaseNow } from "./contact-gate";
import { activateDraft } from "./case-flow";
import { attributeFromCookie } from "./referrals";
import { recordPartnerLeads } from "./partner-leads";
import { isMailConfigured, send } from "./mailer";
import { opsEmailHtml, siteBase } from "./ops-links";
import { COUNTRY_BY_NAME } from "./countries";
import { LOCALE_META, contentLocale, type Locale } from "./i18n";
import { INTAKE } from "./intake-flow-copy";
import { t } from "./localize";
import { MAX_REMINDERS } from "./queue-rules";
import { recordWhatsAppConsent, tickedWhatsApp } from "./whatsapp-consent";

/**
 * Opening a case from the reports themselves. The patient agrees, their files
 * are kept on a draft and read one by one, they correct what was read, and a
 * code to their mobile number turns the draft into their case and account.
 * Until then only the browser that started it (a signed cookie) or the link
 * they asked for can open the draft; its number alone shows nothing.
 */

const COOKIE = "shifain_intake";
const COOKIE_DAYS = 30;
const READABLE = /^(application\/pdf|image\/(png|jpeg|gif|webp|heic|heif))$/;
const seal = (reference: string) => keyedHash(`intake:${reference}`);

export async function rememberDraft(reference: string): Promise<void> {
  (await cookies()).set(COOKIE, `${reference}.${seal(reference)}`, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: COOKIE_DAYS * 86_400 });
}

export async function forgetDraft(): Promise<void> {
  (await cookies()).delete(COOKIE);
}

/** The draft this browser is filling in; null when there is none, or it is already a case. */
export async function currentDraft(): Promise<PatientCase | null> {
  const value = (await cookies()).get(COOKIE)?.value ?? "";
  const at = value.lastIndexOf(".");
  if (at <= 0 || !safeEqual(value.slice(at + 1), seal(value.slice(0, at)))) return null;
  const record = await (await getDb()).collection<PatientCase>("cases").findOne({ _id: value.slice(0, at), status: "draft" });
  return record?.intake && !record.intake.confirmedAt ? record : null;
}

export async function startDraft(input: { locale: Locale; country: string; requested: CaseRequest | null }): Promise<PatientCase> {
  const record = await createIntakeDraft({ locale: input.locale, country: input.country, consentAt: new Date().toISOString(), requested: input.requested });
  await rememberDraft(record._id);
  return record;
}

/** The case file as it stands: what was read, with the patient's corrections over it. */
export function fileOf(intake: IntakeDraft): CaseFile {
  const file = buildCaseFile(intake.readings, intake.edits);
  return { ...file, labs: applyLabEdits(file.labs, intake.labEdits), helper: intake.helper };
}

export type DraftView = {
  reference: string;
  file: Omit<CaseFile, "english">;
  words: string | null;
  helper: IntakeDraft["helper"];
  email: string;
  questions: GapField[];
  /** Signed in with these very details: no code is needed. */
  signedIn: boolean;
};

export async function draftView(record: PatientCase): Promise<DraftView> {
  const { english, ...file } = fileOf(record.intake!);
  void english;
  const identity = await currentPatient().catch(() => null);
  const account = identity?.kind === "email" ? await getPatientAccount(identity.email).catch(() => null) : null;
  // Signed in, their own number is known: it is offered instead of a blank.
  if (!file.values.phone && identity) {
    const phone = identity.kind === "phone" ? `+${identity.digits}` : account?.phone ? `${account.dial}${account.phone}` : "";
    if (phone) {
      file.values.phone = phone;
      delete file.marks.phone;
    }
  }
  if (!file.values.country && record.patient.country) {
    file.values.country = record.patient.country;
    // A guess from where they are browsing: to be looked at.
    file.marks.country = { level: "amber", why: "unsure" };
  }
  return {
    reference: record._id,
    file,
    words: record.intake!.words,
    helper: record.intake!.helper,
    email: record.patient.email ?? (identity?.kind === "email" ? identity.email : ""),
    questions: gapQuestions(file.values),
    signedIn: Boolean(identity),
  };
}

const reload = async (reference: string) => (await getDb()).collection<PatientCase>("cases").findOne({ _id: reference });

/**
 * Keeps the draft's name, number and country up to date, so the team can offer
 * help when the patient, who agreed to be contacted, never finishes.
 */
async function noteContact(record: PatientCase): Promise<void> {
  const { values } = fileOf(record.intake!);
  await (await getDb()).collection<PatientCase>("cases").updateOne(
    { _id: record._id, status: "draft" },
    { $set: { "patient.name": values.name, "patient.phone": values.phone, "patient.country": values.country || record.patient.country, "patient.city": values.city || null, updatedAt: new Date().toISOString() } },
  );
}

const readingLanguage = (locale: Locale) => (locale === "uz" ? "Uzbek, in the Latin alphabet" : LOCALE_META[locale].english);

export type AddFileResult = { ok: true; reading: { title: string; date: string | null; readable: boolean } } | { ok: false; why: "type" | "size" | "count" | "store" };

/** Keeps one file on the draft and reads it. A file nobody could read is still kept, for the coordinator. */
export async function addFile(record: PatientCase, file: File, locale: Locale): Promise<AddFileResult> {
  if (file.size === 0 || file.size > MAX_FILE_BYTES) return { ok: false, why: "size" };
  const body = Buffer.from(await file.arrayBuffer());
  // The bytes decide the type, not the browser's label.
  const mediaType = sniffMediaType(body);
  if (!mediaType || !READABLE.test(mediaType)) return { ok: false, why: "type" };

  const id = crypto.randomBytes(6).toString("hex");
  const filename = file.name.slice(0, 160) || "report";
  const cases = (await getDb()).collection<PatientCase>("cases");
  // The file takes its place first and only while there is room, so files sent at the same time cannot go past the limit.
  const claimed = await cases.findOneAndUpdate(
    { _id: record._id, status: "draft", [`reports.${MAX_FILES - 1}`]: { $exists: false } } as never,
    { $push: { reports: { id, filename, mediaType, bytes: body.byteLength } } } as never,
    { returnDocument: "after" },
  );
  const giveBack = () => cases.updateOne({ _id: record._id }, { $pull: { reports: { id } } } as never);
  if (!claimed) return { ok: false, why: "count" };
  if (claimed.reports.reduce((sum, item) => sum + item.bytes, 0) > MAX_TOTAL_BYTES) {
    await giveBack();
    return { ok: false, why: "size" };
  }
  try {
    await storeReports(record._id, [{ id, filename, mediaType, body }]);
  } catch (error) {
    console.error("[shifain] could not keep a file on a draft", record._id, error);
    await giveBack();
    return { ok: false, why: "store" };
  }

  const reading =
    (await readFileForCase({ fileId: id, filename, mediaType, body }, readingLanguage(locale))) ??
    ({ ...buildEmptyReading(id, filename) } satisfies FileReading);
  await cases.updateOne({ _id: record._id }, { $push: { "intake.readings": reading } } as never);
  await recordPartnerLeads([reading]).catch((error) => console.error("[shifain] could not note partner contacts", error));
  const fresh = await reload(record._id);
  if (fresh?.intake) await noteContact(fresh);
  return { ok: true, reading: { title: reading.title, date: reading.date, readable: reading.readable } };
}

function buildEmptyReading(fileId: string, filename: string): FileReading {
  return {
    fileId, filename, readable: false, title: "", date: null, name: null, age: null, sex: null, country: "", contacts: [], summary: null,
    diagnosis: [], complications: [], diabetes: null, bloodPressure: null, medicines: [], allergies: [], surgeries: [], doctor: null, hospital: null, advised: null, labs: [],
  };
}

export async function removeFile(record: PatientCase, fileId: string): Promise<void> {
  const db = await getDb();
  await db.collection<PatientCase>("cases").updateOne({ _id: record._id, status: "draft" }, { $pull: { reports: { id: fileId }, "intake.readings": { fileId } } } as never);
  await db.collection<{ _id: string; reference: string }>("case_reports").deleteOne({ _id: `${record._id}-${fileId}`, reference: record._id });
}

/** The problem in the patient's own words, read into the same case file. */
export async function addWords(record: PatientCase, words: string, locale: Locale): Promise<void> {
  const text = words.trim().slice(0, 6000);
  const cases = (await getDb()).collection<PatientCase>("cases");
  const reading = text ? await readWordsForCase(text, readingLanguage(locale)) : null;
  const readings = [...record.intake!.readings.filter((item) => item.fileId !== "words"), ...(reading ? [{ ...reading, readable: true }] : [])];
  // Their own words are the summary as they stand, whether or not they could be read further.
  const edits = { ...record.intake!.edits, ...(text ? { summary: text } : {}) };
  await cases.updateOne({ _id: record._id, status: "draft" }, { $set: { "intake.words": text || null, "intake.readings": readings, "intake.edits": edits, intakeRoute: record.reports.length ? "reports" : "description" } });
  const fresh = await reload(record._id);
  if (fresh?.intake) await noteContact(fresh);
}

export type Corrections = { values?: Record<string, unknown>; labs?: Record<string, unknown>; helper?: { name?: unknown; relation?: unknown } | null; email?: unknown; /** The separate WhatsApp box, when ticked. */ whatsapp?: unknown };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Saves what the patient changed; everything else keeps what was read. */
export async function saveCorrections(record: PatientCase, input: Corrections): Promise<PatientCase> {
  const edits = { ...record.intake!.edits };
  for (const field of CASE_FIELDS) {
    const value = input.values?.[field];
    if (typeof value === "string") edits[field] = value.trim().slice(0, FIELD_LIMIT(field));
  }
  const labEdits = { ...record.intake!.labEdits };
  for (const [id, value] of Object.entries(input.labs ?? {}).slice(0, 300)) {
    if (/^[a-z0-9]{1,24}-\d{1,3}$/.test(id) && typeof value === "string") labEdits[id] = value.trim().slice(0, 60);
  }
  const helperName = typeof input.helper?.name === "string" ? input.helper.name.trim().slice(0, 120) : "";
  const helper = input.helper === undefined ? record.intake!.helper : helperName ? { name: helperName, relation: String(input.helper?.relation ?? "").trim().slice(0, 60) } : null;
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase().slice(0, 200) : record.patient.email ?? "";
  await (await getDb()).collection<PatientCase>("cases").updateOne(
    { _id: record._id, status: "draft" },
    { $set: { "intake.edits": edits, "intake.labEdits": labEdits, "intake.helper": helper, "patient.email": EMAIL.test(email) ? email : null } },
  );
  const fresh = (await reload(record._id)) ?? record;
  await noteContact(fresh);
  const phone = fileOf(fresh.intake!).values.phone;
  if (tickedWhatsApp(input.whatsapp) && phone) {
    await recordWhatsAppConsent(phone, "case-form", fresh.locale).catch((error) => console.error("[shifain] could not record WhatsApp consent", error));
  }
  return (await reload(record._id)) ?? fresh;
}

/** What still stops the case from opening, by field. */
export function missingFor(record: PatientCase): CaseField[] {
  const { values } = fileOf(record.intake!);
  const missing: CaseField[] = [];
  if (values.name.replace(/[^\p{L}]/gu, "").length < 2) missing.push("name");
  if (!COUNTRY_BY_NAME.has(values.country) && values.country !== "Other") missing.push("country");
  const digits = normalisePhone(values.phone);
  if (digits.length < 9 || digits.length > 15) missing.push("phone");
  if (!values.summary && !record.reports.length) missing.push("summary");
  return missing;
}

const patientOf = (record: PatientCase) => {
  const { values } = fileOf(record.intake!);
  return { name: values.name, phone: values.phone.startsWith("+") ? values.phone : `+${normalisePhone(values.phone)}`, country: values.country, city: values.city || null, email: record.patient.email };
};

export type CodeAnswer = { status: "sent"; via: string | null } | { status: "dev"; code: string } | { status: "failed" } | { status: "invalid" } | { status: "none" };

/** Sends the code to the number on the case; "none" when the signed-in patient needs none. */
export async function sendCode(record: PatientCase): Promise<CodeAnswer> {
  const patient = patientOf(record);
  const gate = await mayOpenCaseNow(patient);
  if (gate.identity && gate.open) return { status: "none" };
  const answer = await requestPhoneCode(patient.phone, { signUp: true });
  if (answer.status === "failed") {
    await (await getDb()).collection<PatientCase>("cases").updateOne({ _id: record._id }, { $set: { "intake.codeFailed": true } });
    return { status: "failed" };
  }
  if (answer.status === "sent") return { status: "sent", via: answer.via ?? null };
  return answer;
}

export type ConfirmAnswer = { ok: true; reference: string; account: "new" | "existing" | "none" } | { ok: false; why: "code" | "password" | "known" | "missing" };

/**
 * Opens the case. The number is proved by the code; a signed-in patient is
 * proved already. Only when no code could be sent at all does the case open
 * without one, as the website form always did, for a number nobody holds yet;
 * no account or session comes with it.
 */
export async function confirmDraft(record: PatientCase, input: { code: string; password: string }): Promise<ConfirmAnswer> {
  if (missingFor(record).length) return { ok: false, why: "missing" };
  const patient = patientOf(record);
  const gate = await mayOpenCaseNow(patient);
  let account: "new" | "existing" | "none" = "none";
  if (!(gate.identity && gate.open)) {
    if (input.password && input.password.length < MIN_PASSWORD) return { ok: false, why: "password" };
    const digits = input.code ? await verifyPhoneCode(patient.phone, input.code) : null;
    if (digits) {
      const result = await ensurePhoneAccount(digits, { name: patient.name, country: patient.country, locale: record.locale }, input.password ? await hashPassword(input.password) : null);
      await startPatientSession(digits);
      account = result.existing ? "existing" : "new";
    } else if (!record.intake!.codeFailed || input.code) {
      return { ok: false, why: "code" };
    } else if (!gate.open) {
      return { ok: false, why: "known" };
    }
  }

  await keepConfirmed(record, patient);
  if (!(await activateDraft(record._id))) return { ok: false, why: "missing" };
  if (gate.identity?.kind === "email") await linkCaseToAccount(record._id, gate.identity.email).catch(() => undefined);
  await attributeFromCookie({ ...record, patient }, "link").catch(() => undefined);
  await forgetDraft();
  return { ok: true, reference: record._id, account };
}

/**
 * Opens an unfinished case for a patient a coordinator has spoken to: the call
 * to their number stands in for the code. It makes no account and signs nobody
 * in. Returns what is still missing, when something is.
 */
export async function openForPatient(record: PatientCase, by: string): Promise<CaseField[] | "opened" | "gone"> {
  if (record.intake && !record.intake.confirmedAt) {
    const missing = missingFor(record);
    if (missing.length) return missing;
    await keepConfirmed(record, patientOf(record));
  }
  if (!(await activateDraft(record._id))) return "gone";
  await (await getDb()).collection<PatientCase>("cases").updateOne({ _id: record._id }, { $push: { planEdits: { at: new Date().toISOString(), via: "coordinator", change: `Opened with the patient on the phone by ${by}` } } } as never);
  return "opened";
}

/** Writes the case as confirmed onto its draft, ready to be opened. */
async function keepConfirmed(record: PatientCase, patient: ReturnType<typeof patientOf>): Promise<void> {
  const now = new Date().toISOString();
  const file = confirmedFile(record.intake!, now);
  await (await getDb()).collection<PatientCase>("cases").updateOne(
    { _id: record._id, status: "draft" },
    {
      $set: {
        patient,
        caseFile: file,
        // The planner reads the confirmed case, so a misread name or number is not carried into the plan.
        description: caseFileText(file) || null,
        statedNeed: file.english.diagnosis.split("\n")[0]?.slice(0, 200) || null,
        intakeRoute: record.reports.length ? "reports" : "description",
        "intake.confirmedAt": now,
        "intake.resume": null,
        updatedAt: now,
      },
    },
  );
}

/**
 * The file as confirmed. What the reader was unsure of stays marked for the
 * coordinator even though the patient has said it is right: a second pair of
 * eyes compares it with the page before a hospital reads it.
 */
export function confirmedFile(intake: IntakeDraft, at: string): CaseFile {
  const file = fileOf(intake);
  const read = buildCaseFile(intake.readings);
  const marks: CaseFile["marks"] = {};
  for (const field of CASE_FIELDS) {
    if ((IDENTITY_FIELDS as readonly string[]).includes(field) || !file.values[field]) continue;
    if (read.values[field] && read.values[field] !== file.values[field]) marks[field] = { level: "amber", why: "differs" };
    else if (read.marks[field] && read.values[field]) marks[field] = read.marks[field];
  }
  const wasMarked = new Map(read.labs.map((lab) => [lab.id, lab]));
  const labs = file.labs.map((lab) => {
    const before = wasMarked.get(lab.id);
    return { ...lab, checked: false, mark: before && before.value !== lab.value ? { level: "amber" as const, why: "differs" as const } : before?.mark ?? null };
  });
  return { ...file, marks, labs, confirmedAt: at, checkedAt: null, checkedBy: null };
}

// ---------------------------------------------------------------- finishing later

const RESUME_DAYS = 30;
const resumeHash = (token: string) => keyedHash(`intake-resume:${token}`);

/** Emails a link that opens the draft again. The email says nothing about the illness. */
export async function sendResumeLink(record: PatientCase, email: string, locale: Locale): Promise<boolean> {
  if (!EMAIL.test(email) || !isMailConfigured()) return false;
  const token = crypto.randomBytes(24).toString("base64url");
  await (await getDb()).collection<PatientCase>("cases").updateOne(
    { _id: record._id, status: "draft" },
    { $set: { "patient.email": email.toLowerCase(), "intake.resume": { hash: resumeHash(token), expiresAt: new Date(Date.now() + RESUME_DAYS * 86_400_000).toISOString() } } },
  );
  const lang = contentLocale(locale);
  const lines = [t(INTAKE.mail.lead, lang), "", `${t(INTAKE.mail.button, lang)}: ${siteBase()}/api/intake/resume?token=${token}`, "", t(INTAKE.mail.foot, lang)];
  return send(email, t(INTAKE.mail.subject, lang), lines.join("\n"), opsEmailHtml(lines));
}

/**
 * One reminder to finish, at most two in all, each with its own link so the one
 * the patient asked for keeps working. The place in the list is taken before
 * the email goes, so two servers cannot both send it.
 */
export async function sendReminder(record: PatientCase, now = Date.now()): Promise<"sent" | "enough" | "no-email" | "failed"> {
  const email = record.patient.email ?? "";
  if (!record.intake || !record.consentAt || !EMAIL.test(email) || !isMailConfigured()) return "no-email";
  const token = crypto.randomBytes(24).toString("base64url");
  const count = record.desk?.reminders?.length ?? 0;
  const reminder = { at: new Date(now).toISOString(), hash: resumeHash(token), expiresAt: new Date(now + RESUME_DAYS * 86_400_000).toISOString() };
  if (count >= MAX_REMINDERS) return "enough";
  const taken = await (await getDb()).collection<PatientCase>("cases").updateOne({ _id: record._id, status: "draft", [`desk.reminders.${count}`]: { $exists: false } } as never, { $push: { "desk.reminders": reminder } } as never);
  if (!taken.modifiedCount) return "enough";
  const lang = contentLocale(record.locale as Locale);
  const lines = [t(INTAKE.remind.lead, lang), "", `${t(INTAKE.mail.button, lang)}: ${siteBase()}/api/intake/resume?token=${token}`, "", t(count ? INTAKE.remind.last : INTAKE.remind.first, lang), t(INTAKE.mail.foot, lang)];
  return (await send(email, t(INTAKE.mail.subject, lang), lines.join("\n"), opsEmailHtml(lines)).catch(() => false)) ? "sent" : "failed";
}

/** The draft a "finish later" link opens, while the link is valid. */
export async function draftForToken(token: string): Promise<PatientCase | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const record = await (await getDb()).collection<PatientCase>("cases").findOne({ $or: [{ "intake.resume.hash": resumeHash(token) }, { "desk.reminders.hash": resumeHash(token) }], status: "draft" } as never);
  const expires = record?.intake?.resume?.hash === resumeHash(token) ? record.intake.resume.expiresAt : record?.desk?.reminders?.find((item) => item.hash === resumeHash(token))?.expiresAt;
  return record && expires && Date.parse(expires) > Date.now() ? record : null;
}
