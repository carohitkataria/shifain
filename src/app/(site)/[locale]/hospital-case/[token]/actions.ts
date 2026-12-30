"use server";

import { redirect } from "next/navigation";
import { requestForToken, saveHospitalReply } from "@/lib/case-options";
import { readReply } from "@/lib/flow-rules";
import { allowHit } from "@/lib/rate-limit";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n";

/** The hospital answers through its private link; the patient and the coordinator are told at once. */
export async function hospitalReplyAction(formData: FormData) {
  const raw = String(formData.get("locale") ?? "");
  const locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const token = String(formData.get("token") ?? "").slice(0, 80);
  const page = `/${locale}/hospital-case/${encodeURIComponent(token)}`;
  const found = await requestForToken(token);
  if (!found) redirect(page);
  if (!allowHit(`hospital-case:${found.request.id}`, 20, 60 * 60_000)) redirect(`${page}?err=slow`);
  const problem = await saveHospitalReply(found.record, found.request, readReply(formData), "hospital");
  redirect(problem ? `${page}?err=${problem}#reply` : `${page}?ok=1`);
}
