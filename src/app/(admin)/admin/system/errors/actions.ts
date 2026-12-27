"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/auth";
import { clearError } from "@/lib/error-log";

/** Marks one kind of error as dealt with; it comes back if it happens again. */
export async function clearErrorAction(formData: FormData) {
  if (!(await isAuthenticated())) redirect("/admin/login");
  const id = String(formData.get("id") ?? "");
  if (/^[a-f0-9]{20}$/.test(id)) await clearError(id);
  revalidatePath("/admin/system/errors");
  redirect("/admin/system/errors");
}
