"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ownedCase } from "@/lib/patient-portal";
import { acceptQuote, answerHospital, chooseHospital, holdCase, resumeCase, saveCheckin } from "@/lib/case-options";
import { CHECKINS, FEELINGS, HOLD_REASONS, hasAccepted, type CheckinKey, type Feeling, type HoldReason } from "@/lib/flow-rules";
import type { JourneyCase } from "@/lib/journey";
import { allowHit } from "@/lib/rate-limit";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n";

/** What the patient decides along the seven steps. Only the case's own patient, never a family viewer. */

const text = (formData: FormData, name: string, max: number) => String(formData.get(name) ?? "").trim().slice(0, max);

async function mine(formData: FormData, page: "" | "options") {
  const raw = text(formData, "locale", 8);
  const locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const reference = text(formData, "reference", 40).toUpperCase();
  const owned = reference ? await ownedCase(reference) : null;
  if (!owned || owned.viewer.role !== "patient") redirect(`/${locale}/portal/patient/login`);
  const path = `/${locale}/portal/patient${page ? `/${page}` : ""}`;
  const back = (note: string, to = path): never => {
    revalidatePath(path);
    redirect(`${to}?case=${encodeURIComponent(reference)}&done=${note}`);
  };
  if (!allowHit(`flow:${reference}`, 40, 60 * 60_000)) back("slow");
  return { record: owned.record as JourneyCase, back, home: `/${locale}/portal/patient` };
}

export async function chooseHospitalAction(formData: FormData) {
  const { record, back } = await mine(formData, "options");
  if (formData.get("share") !== "yes") back("missing");
  const result = await chooseHospital(record, {
    hospitalId: text(formData, "hospitalId", 120) || null,
    doctorId: text(formData, "doctorId", 120) || null,
    alsoAsk: formData.getAll("alsoAsk").map((value) => String(value).slice(0, 120)).slice(0, 10),
  });
  back(result === "ok" ? "asked" : "missing");
}

export async function answerHospitalAction(formData: FormData) {
  const { record, back } = await mine(formData, "options");
  back((await answerHospital(record, text(formData, "request", 40), text(formData, "answer", 2000))) ? "sent" : "missing");
}

export async function acceptQuoteAction(formData: FormData) {
  const { record, back, home } = await mine(formData, "options");
  if (await acceptQuote(record, text(formData, "request", 40), text(formData, "seen", 40))) back("accepted", home);
  back("price-changed");
}

export async function holdAction(formData: FormData) {
  const { record, back } = await mine(formData, "");
  const reason = HOLD_REASONS.find((item) => item === text(formData, "reason", 20)) as HoldReason | undefined;
  if (!reason) back("missing");
  await holdCase(record, reason!, text(formData, "note", 1000) || null);
  back("paused");
}

export async function resumeAction(formData: FormData) {
  const { record, back } = await mine(formData, "");
  await resumeCase(record);
  back("saved");
}

export async function checkinAction(formData: FormData) {
  const { record, back } = await mine(formData, "");
  const key = CHECKINS.find((item) => item.key === text(formData, "key", 20))?.key as CheckinKey | undefined;
  const feeling = FEELINGS.find((item) => item === text(formData, "feeling", 20)) as Feeling | undefined;
  if (!key || !feeling || !hasAccepted(record)) back("missing");
  await saveCheckin(record, key!, feeling!, text(formData, "note", 1000) || null);
  back("sent");
}
