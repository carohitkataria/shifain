"use server";

import { redirect } from "next/navigation";
import { ownedCase } from "@/lib/patient-portal";
import { saveDetails, uploadForStep } from "@/lib/visa";
import { DETAIL_FIELDS, detailProblems, type VisaDetails, type VisaStep } from "@/lib/visa-rules";
import { allowHit } from "@/lib/rate-limit";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";

/**
 * The patient's visa actions: save the passport details, upload a document.
 * Only the case's own patient (not a family viewer) may change it.
 */

const PATIENT_UPLOADS: readonly VisaStep[] = ["passport", "photo", "reports", "attendants"];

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
  return { locale, reference, back };
}

export async function saveVisaDetailsAction(formData: FormData) {
  const { reference, back } = await patientCase(formData);
  const details = Object.fromEntries(DETAIL_FIELDS.map((field) => [field, String(formData.get(field) ?? "").trim().slice(0, field === "homeAddress" ? 300 : 120)])) as VisaDetails;
  details.passportNumber = details.passportNumber.toUpperCase().replace(/\s+/g, "");
  const problems = detailProblems(details, new Date().toISOString().slice(0, 10));
  await saveDetails(reference, details, Object.keys(problems).length === 0);
  redirect(back(Object.keys(problems).length ? "check=1" : "ok=saved"));
}

export async function uploadVisaFileAction(formData: FormData) {
  const { reference, back } = await patientCase(formData);
  const step = String(formData.get("step") ?? "") as VisaStep;
  const file = formData.get("file");
  if (!PATIENT_UPLOADS.includes(step) || !(file instanceof File) || file.size === 0 || !allowHit(`visa-upload:${reference}`, 40, 60 * 60_000)) redirect(back("err=file"));
  // The photo must be a picture; the rest may be a PDF or a picture (checked from the file's bytes).
  if (step === "photo" && !/^image\//.test(file.type)) redirect(back("err=file"));
  const ok = await uploadForStep(reference, step, file, "patient", "portal");
  redirect(back(ok ? "ok=uploaded" : "err=file"));
}
