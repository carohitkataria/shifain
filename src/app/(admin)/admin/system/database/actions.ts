"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/auth";
import { DELETE_ALL_PHRASE, purgeCases, purgeSummary } from "@/lib/case-purge";
import { currentActor } from "@/lib/onboarding";
import { erasePerson, erasureSummary } from "@/lib/person-erase";
import { stopWhatsApp } from "@/lib/whatsapp-consent";

/**
 * Deletes every case at once, with their reports, messages, appointments and
 * codes: for clearing test data. The owner types the phrase exactly.
 */
export async function deleteAllCasesAction(formData: FormData) {
  if (!(await isAuthenticated())) redirect("/admin/login");
  if (String(formData.get("phrase") ?? "").trim() !== DELETE_ALL_PHRASE) {
    redirect(`/admin/system/database?purge=${encodeURIComponent(`Nothing deleted: type ${DELETE_ALL_PHRASE} exactly.`)}#danger`);
  }
  const count = await purgeCases({ all: true }, (await currentActor()) || "admin");
  revalidatePath("/admin/cases");
  revalidatePath("/admin");
  redirect(`/admin/system/database?purge=${encodeURIComponent(purgeSummary(count))}#danger`);
}

/**
 * A deletion request (the public data-deletion page): everything that
 * identifies one person, found by their number and/or email. The owner types
 * DELETE to confirm.
 */
export async function deletePersonAction(formData: FormData) {
  if (!(await isAuthenticated())) redirect("/admin/login");
  const back = (message: string) => redirect(`/admin/system/database?person=${encodeURIComponent(message)}#privacy`);
  if (String(formData.get("confirm") ?? "").trim() !== "DELETE") back("Nothing deleted: type DELETE to confirm.");
  const count = await erasePerson({ phone: String(formData.get("phone") ?? ""), email: String(formData.get("email") ?? "") }, (await currentActor()) || "admin");
  revalidatePath("/admin/cases");
  revalidatePath("/admin");
  back(erasureSummary(count));
}

/** Someone asked by email (or told a coordinator) to stop WhatsApp messages. */
export async function stopWhatsAppAction(formData: FormData) {
  if (!(await isAuthenticated())) redirect("/admin/login");
  const stopped = await stopWhatsApp(String(formData.get("phone") ?? ""), "staff");
  redirect(`/admin/system/database?person=${encodeURIComponent(stopped ? "WhatsApp is stopped for that number. The console's WhatsApp buttons for it are switched off." : "Give the full mobile number with its country code.")}#privacy`);
}
