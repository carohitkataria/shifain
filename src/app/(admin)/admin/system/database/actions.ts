"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/auth";
import { DELETE_ALL_PHRASE, purgeCases, purgeSummary } from "@/lib/case-purge";
import { currentActor } from "@/lib/onboarding";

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
