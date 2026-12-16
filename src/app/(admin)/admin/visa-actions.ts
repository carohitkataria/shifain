"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/auth";
import { currentActor } from "@/lib/onboarding";
import { withDrawer } from "@/lib/console-url";
import { changeVisa, letterLink, loadVisa, markStep, uploadForStep } from "@/lib/visa";
import { careContext } from "@/lib/journey";
import { send } from "@/lib/mailer";
import { opsEmailHtml } from "@/lib/ops-links";
import { VISA_ROUTES, VISA_STEPS, type VisaRoute, type VisaStep } from "@/lib/visa-rules";

/**
 * The coordinator's visa actions, from the case's Visa tab: accept or send
 * back a document, upload the hospital letter or the e-visa, record the
 * check and the application, and (re)send the hospital its upload link.
 */

async function guard() {
  if (!(await isAuthenticated())) redirect("/admin/login");
}
const text = (formData: FormData, name: string, max = 300) => String(formData.get(name) ?? "").trim().slice(0, max);
const stepOf = (formData: FormData): VisaStep | null => {
  const value = text(formData, "step", 20);
  return (VISA_STEPS as readonly string[]).includes(value) ? (value as VisaStep) : null;
};
const backOf = (formData: FormData) => {
  const back = text(formData, "back", 400);
  return /^\/admin(\/[\w-]+)*(\?[\w=&%.:+-]*)?$/.test(back) ? back : "/admin/cases";
};
const finish = (formData: FormData, reference: string, note: string): never => {
  const target = withDrawer(backOf(formData), { d: "case", ref: reference, tab: "visa" });
  const [path, query = ""] = target.split("?");
  const params = new URLSearchParams(query);
  params.set("done", note);
  revalidatePath(path);
  redirect(`${path}?${params}`);
};

/** Accept a patient's document, or send it back with a note (the patient is told). */
export async function visaDecideAction(formData: FormData) {
  await guard();
  const reference = text(formData, "reference", 40);
  const step = stepOf(formData);
  if (!step) finish(formData, reference, "Choose a step");
  const by = (await currentActor()) || "desk";
  if (formData.get("decision") === "reject") {
    const note = text(formData, "note", 300);
    if (!note) finish(formData, reference, "Say what needs fixing, so the patient knows");
    await changeVisa(reference, markStep(step!, { status: "rejected", note }, by), "coordinator", `${step} sent back`);
    finish(formData, reference, "Sent back to the patient");
  }
  await changeVisa(reference, markStep(step!, { status: "done" }, by), "coordinator", `${step} accepted`);
  finish(formData, reference, "Marked done");
}

/** The coordinator uploads a file for a step: usually the hospital letter or the e-visa. */
export async function visaUploadAction(formData: FormData) {
  await guard();
  const reference = text(formData, "reference", 40);
  const step = stepOf(formData);
  const file = formData.get("file");
  if (!step || !(file instanceof File) || file.size === 0) finish(formData, reference, "Choose a PDF or image");
  const ok = await uploadForStep(reference, step!, file as File, step === "letter" ? "hospital" : "shifain", "coordinator");
  finish(formData, reference, ok ? "Uploaded" : "That file could not be used (PDF or image, up to 14 MB)");
}

/** Documents checked, or the application filed (with its number). */
export async function visaMarkAction(formData: FormData) {
  await guard();
  const reference = text(formData, "reference", 40);
  const step = stepOf(formData);
  if (step !== "review" && step !== "filed") finish(formData, reference, "Choose a step");
  const by = (await currentActor()) || "desk";
  const applicationId = text(formData, "applicationId", 60);
  if (step === "filed" && !applicationId) finish(formData, reference, "Enter the application number");
  await changeVisa(
    reference,
    (visa) => ({ ...markStep(step!, { status: "done", note: step === "filed" ? `Application ${applicationId}` : null }, by)(visa), ...(step === "filed" ? { applicationId } : {}) }),
    "coordinator",
    step === "filed" ? `application ${applicationId} filed` : "documents checked",
  );
  finish(formData, reference, step === "filed" ? "Application recorded" : "Documents marked as checked");
}

/** A fresh upload link for the hospital, emailed to its international desk (and shown here). */
export async function visaHospitalLinkAction(formData: FormData) {
  await guard();
  const reference = text(formData, "reference", 40);
  const loaded = await loadVisa(reference);
  if (!loaded) finish(formData, reference, "Case not found");
  const link = await letterLink(reference);
  const ctx = await careContext(loaded!.record);
  const email = ctx.hospital?.internationalDesk?.email;
  if (email) {
    const lines = [
      `Please upload the doctor's invitation letter for the e-Medical visa of ${loaded!.record.patient.name} (case ${reference}).`,
      "",
      `Upload the letter: ${link}`,
      "",
      "The link works for 30 days.",
    ];
    await send(email, `Visa letter needed: case ${reference}`, lines.join("\n"), opsEmailHtml(lines)).catch(() => false);
  }
  finish(formData, reference, email ? `Link emailed to ${email}` : `No hospital email on file. Send this link: ${link}`);
}

/** How the patient's visa is handled: Shifain applies, their own visa, none needed, or back to the patient's choice. */
export async function visaNeededAction(formData: FormData) {
  await guard();
  const reference = text(formData, "reference", 40);
  const value = text(formData, "route", 10);
  const route = (VISA_ROUTES as readonly string[]).includes(value) ? (value as VisaRoute) : null;
  await changeVisa(reference, (visa) => ({ ...visa, route }), "coordinator", route ? `route set to ${route}` : "route cleared: the patient chooses");
  finish(formData, reference, route ? `Visa route: ${route}` : "Visa route cleared");
}
