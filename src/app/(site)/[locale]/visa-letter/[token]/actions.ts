"use server";

import { redirect } from "next/navigation";
import { caseForLetterToken, uploadForStep } from "@/lib/visa";
import { allowHit } from "@/lib/rate-limit";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n";

/** The hospital uploads the doctor's letter through its secure link; the coordinator is told next. */
export async function uploadLetterAction(formData: FormData) {
  const raw = String(formData.get("locale") ?? "");
  const locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const token = String(formData.get("token") ?? "").slice(0, 80);
  const page = `/${locale}/visa-letter/${encodeURIComponent(token)}`;
  const reference = await caseForLetterToken(token);
  if (!reference) redirect(`${page}?err=expired`);
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0 || !allowHit(`visa-letter:${reference}`, 20, 60 * 60_000)) redirect(`${page}?err=file`);
  const ok = await uploadForStep(reference, "letter", file, "hospital", "coordinator");
  redirect(`${page}?${ok ? "ok=1" : "err=file"}`);
}
