"use server";

import { redirect } from "next/navigation";
import { ownedCase } from "@/lib/patient-portal";
import { chooseRoute, loadVisa, saveDetails, uploadForStep, uploadOwnVisa } from "@/lib/visa";
import { DETAIL_FIELDS, detailProblems, ownVisaProblems, patientPartDone, PATIENT_UPLOAD_STEPS, routesFor, type VisaDetails, type VisaRoute, type VisaStep } from "@/lib/visa-rules";
import { readPassport } from "@/lib/passport";
import { passportNameOnCase } from "@/lib/case-options";
import { allowHit } from "@/lib/rate-limit";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";

/**
 * The patient's visa actions: save the passport details, upload a document.
 * Only the case's own patient (not a family viewer) may change it.
 */

const PATIENT_UPLOADS = PATIENT_UPLOAD_STEPS;

function localeOf(formData: FormData): Locale {
  const value = String(formData.get("locale") ?? "");
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

async function patientCase(formData: FormData) {
  const locale = localeOf(formData);
  const reference = String(formData.get("reference") ?? "").trim().toUpperCase().slice(0, 40);
  const owned = reference ? await ownedCase(reference) : null;
  if (!owned || owned.viewer.role !== "patient") redirect(`/${locale}/portal/patient/login`);
  const back = (note: string) => `/${locale}/portal/patient/visa?case=${encodeURIComponent(reference)}&${note}`;
  return { locale, reference, back, country: owned.record.patient.country };
}

function detailsFrom(formData: FormData): VisaDetails {
  const details = Object.fromEntries(DETAIL_FIELDS.map((field) => [field, String(formData.get(field) ?? "").trim().slice(0, field === "homeAddress" ? 300 : 120)])) as VisaDetails;
  details.passportNumber = details.passportNumber.toUpperCase().replace(/\s+/g, "");
  return details;
}

/**
 * Passport details typed but not saved yet come along with an upload
 * (VisaUploadForm). They are kept, never newly marked complete: the patient
 * still presses Submit.
 */
async function keepTypedDetails(reference: string, formData: FormData): Promise<void> {
  if (!formData.has("fullName")) return;
  const loaded = await loadVisa(reference);
  if (!loaded) return;
  const details = detailsFrom(formData);
  if (DETAIL_FIELDS.every((field) => details[field] === (loaded.visa.details?.[field] ?? ""))) return;
  const wasDone = loaded.visa.steps.details?.status === "done";
  await saveDetails(reference, details, wasDone && Object.keys(detailProblems(details, new Date().toISOString().slice(0, 10))).length === 0);
}

export async function saveVisaDetailsAction(formData: FormData) {
  const { locale, reference, back, country } = await patientCase(formData);
  if (!routesFor(country).length) redirect(back("err=route"));
  const details = detailsFrom(formData);
  const problems = detailProblems(details, new Date().toISOString().slice(0, 10));
  await saveDetails(reference, details, Object.keys(problems).length === 0);
  if (Object.keys(problems).length) redirect(back("check=1"));
  // "Submit": everything the patient owes is in, so on to the next step of the journey.
  if (formData.get("submit") === "1") {
    const loaded = await loadVisa(reference);
    if (loaded && patientPartDone(loaded.visa)) redirect(`/${locale}/portal/patient?case=${encodeURIComponent(reference)}&done=visa`);
    redirect(back("ok=saved&more=1"));
  }
  redirect(back("ok=saved"));
}

export async function uploadVisaFileAction(formData: FormData) {
  const { reference, back, country } = await patientCase(formData);
  // No visa step for a patient travelling within India.
  if (!routesFor(country).length) redirect(back("err=route"));
  await keepTypedDetails(reference, formData);
  const step = String(formData.get("step") ?? "") as VisaStep;
  const file = formData.get("file");
  if (!PATIENT_UPLOADS.includes(step) || !(file instanceof File) || file.size === 0 || !allowHit(`visa-upload:${reference}`, 40, 60 * 60_000)) redirect(back("err=file"));
  // The photo must be a picture; the rest may be a PDF or a picture (checked from the file's bytes).
  if (step === "photo" && !/^image\//.test(file.type)) redirect(back("err=file"));
  const ok = await uploadForStep(reference, step, file, "patient", "portal");
  // The passport fills in the form above it; when it cannot be read, the patient types it.
  if (ok && step === "passport" && (await readPassport(reference, file).catch(() => false))) redirect(back("ok=read"));
  redirect(back(ok ? "ok=uploaded" : "err=file"));
}

/** The passport and the reports name the patient differently: the patient says the passport's name is right. */
export async function passportNameAction(formData: FormData) {
  const { reference, back } = await patientCase(formData);
  await passportNameOnCase(reference);
  redirect(back("ok=saved"));
}

/** The patient's choice of how to get the visa; "no visa needed" only from a country India lets in without one. */
export async function visaRouteAction(formData: FormData) {
  const { reference, back, country } = await patientCase(formData);
  const route = String(formData.get("route") ?? "") as VisaRoute;
  if (!routesFor(country).includes(route)) redirect(back("err=route"));
  await chooseRoute(reference, route);
  redirect(back(`ok=${route}`));
}

/** A visa the patient already holds: the file, its number and how long it is valid. */
export async function ownVisaAction(formData: FormData) {
  const { reference, back, country } = await patientCase(formData);
  if (!routesFor(country).includes("own")) redirect(back("err=route"));
  const own = { number: String(formData.get("number") ?? "").trim().toUpperCase().slice(0, 40), validUntil: String(formData.get("validUntil") ?? "").trim().slice(0, 10) };
  const problems = ownVisaProblems(own, new Date().toISOString().slice(0, 10));
  if (problems.length) redirect(back(`own=${problems.join(",")}`));
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0 || !allowHit(`visa-upload:${reference}`, 40, 60 * 60_000)) redirect(back("err=file"));
  const ok = await uploadOwnVisa(reference, file, own);
  redirect(back(ok ? "ok=uploaded" : "err=file"));
}
