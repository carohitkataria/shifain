"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { allowHit, recentHits, recordHit, slowdownMs } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-meta";
import { authenticate, currentPartner, endPartnerSession, startPartnerSession } from "@/lib/partner-auth";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";
import { getDb } from "@/lib/db";
import { saveHospitalReply } from "@/lib/case-options";
import { readReply } from "@/lib/flow-rules";
import { uploadForStep } from "@/lib/visa";
import { saveJourneyItem, setCare } from "@/lib/journey";
import { alertTeam, alertTeamPlain } from "@/lib/team-alerts";
import { caseForHospital, doctorsAt, scopeOf, type Scope } from "@/lib/hospital-work";
import { KIND_LABEL, isHospitalKind } from "@/lib/hospital-work-rules";
import type { JourneyItem } from "@/lib/journey-rules";

const WINDOW = 15 * 60_000;

function localeOf(formData: FormData): Locale {
  const value = String(formData.get("locale") ?? "");
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

export async function hospitalLoginAction(formData: FormData) {
  const locale = localeOf(formData);
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const password = String(formData.get("password") ?? "").slice(0, 200);
  // The same limits as the doctor and team sign-ins: hard per address, a growing pause per account.
  const ip = clientIpFrom(await headers());
  if (!allowHit(`hospital-ip-id:${ip}:${email}`, 10, WINDOW) || !allowHit(`hospital-ip:${ip}`, 30, WINDOW)) {
    redirect(`/${locale}/portal/hospital/login?error=slow`);
  }
  const wait = slowdownMs(recentHits(`hospital-fail:${email}`, WINDOW));
  if (wait) await new Promise((resolve) => setTimeout(resolve, wait));

  const user = await authenticate(email, password).catch((error) => {
    console.error("[shifain] hospital sign-in failed", error);
    return null;
  });

  if (!user || user.role !== "hospital") {
    recordHit(`hospital-fail:${email}`, WINDOW);
    redirect(`/${locale}/portal/hospital/login?error=1`);
  }

  await startPartnerSession(user);
  redirect(`/${locale}/portal/hospital`);
}

export async function hospitalLogoutAction(formData: FormData) {
  const locale = localeOf(formData);
  await endPartnerSession();
  redirect(`/${locale}/portal/hospital/login`);
}

// ---------------------------------------------------------------- the portal's work
//
// Every action below re-reads the signed-in login and its hospitals, and only
// touches a case a coordinator sent to one of them, or one of its own
// hospitals' records. Patients and coordinators are told the way the desk
// tells them.


const PORTAL = (locale: Locale) => `/${locale}/portal/hospital`;
const text = (formData: FormData, name: string, max: number) => String(formData.get(name) ?? "").trim().slice(0, max);

async function signedIn(locale: Locale): Promise<{ name: string; scope: Scope }> {
  const user = await currentPartner().catch(() => null);
  if (!user || user.role !== "hospital") redirect(`${PORTAL(locale)}/login`);
  return { name: user.name, scope: await scopeOf(user) };
}

/** The case behind a form, only when it was sent to one of this login's hospitals. */
async function caseFromForm(formData: FormData) {
  const locale = localeOf(formData);
  const { name, scope } = await signedIn(locale);
  const reference = text(formData, "reference", 40);
  const requestId = text(formData, "requestId", 40) || null;
  const found = await caseForHospital(scope, reference, requestId);
  if (!found) redirect(`${PORTAL(locale)}/cases`);
  const page = `${PORTAL(locale)}/cases/${encodeURIComponent(found.record._id)}?r=${encodeURIComponent(found.request.id)}`;
  return { locale, name, scope, found, page };
}

export async function portalReplyAction(formData: FormData) {
  const { found, page } = await caseFromForm(formData);
  if (!allowHit(`hospital-portal-reply:${found.request.id}`, 20, 60 * 60_000)) redirect(`${page}&err=slow#reply`);
  const problem = await saveHospitalReply(found.record as never, found.request, readReply(formData), "hospital");
  redirect(problem ? `${page}&err=${problem}#reply` : `${page}&ok=reply`);
}

export async function portalVisaLetterAction(formData: FormData) {
  const { found, page } = await caseFromForm(formData);
  if (found.stage !== "ours" || !found.row.visa) redirect(`${page}&err=visa#visa`);
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0 || !allowHit(`hospital-portal-visa:${found.record._id}`, 20, 60 * 60_000)) redirect(`${page}&err=file#visa`);
  const ok = await uploadForStep(found.record._id, "letter", file, "hospital", "coordinator");
  redirect(`${page}&${ok ? "ok=visa" : "err=file"}#visa`);
}

export async function portalAssignDoctorAction(formData: FormData) {
  const { found, page, name } = await caseFromForm(formData);
  if (found.stage !== "ours") redirect(page);
  const doctorId = text(formData, "doctorId", 80);
  const doctor = (await doctorsAt(found.request.hospitalId)).find((item) => item.id === doctorId);
  if (!doctor) redirect(`${page}&err=doctor#doctor`);
  await setCare(found.record._id, { hospitalId: found.request.hospitalId, doctorId: doctor.id }, "coordinator");
  await alertTeam(found.record._id, `${found.request.hospitalName} assigned the treating doctor: ${doctor.name} (by ${name}).`).catch(() => undefined);
  redirect(`${page}&ok=doctor#doctor`);
}

const STATUSES = ["pending", "booked", "done", "cancelled"] as const;

export async function portalDateAction(formData: FormData) {
  const { found, page, name } = await caseFromForm(formData);
  if (found.stage !== "ours") redirect(page);
  const kind = text(formData, "kind", 20);
  const date = text(formData, "date", 10);
  const time = text(formData, "time", 5);
  const status = (STATUSES as readonly string[]).includes(text(formData, "status", 12)) ? (text(formData, "status", 12) as JourneyItem["status"]) : "booked";
  if (!isHospitalKind(kind) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || (time && !/^\d{2}:\d{2}$/.test(time))) redirect(`${page}&err=date#dates`);
  const journey = (found.record.journey as JourneyItem[] | undefined) ?? [];
  const id = text(formData, "id", 40) || null;
  const existing = id ? journey.find((item) => item.id === id) : null;
  // Only the hospital's own steps of the stay; flights, hotel and cars stay with the desk.
  if (id && (!existing || !isHospitalKind(existing.kind))) redirect(`${page}&err=date#dates`);
  await saveJourneyItem(
    found.record._id,
    {
      id,
      kind,
      title: existing?.title ?? KIND_LABEL[kind],
      status,
      date,
      time: time || null,
      place: existing?.place ?? found.request.hospitalName,
      detail: text(formData, "detail", 300) || existing?.detail || null,
      bring: existing?.bring ?? null,
    },
    "coordinator",
  );
  await alertTeam(found.record._id, `${found.request.hospitalName} set ${KIND_LABEL[kind].toLowerCase()}: ${date}${time ? ` ${time}` : ""} (${status}), by ${name}.`).catch(() => undefined);
  redirect(`${page}&ok=date#dates`);
}

const VISIT_STATUSES = ["confirmed", "completed", "cancelled", "no_show"] as const;

export async function portalVisitAction(formData: FormData) {
  const locale = localeOf(formData);
  const { name, scope } = await signedIn(locale);
  const back = text(formData, "back", 200).startsWith(PORTAL(locale)) ? text(formData, "back", 200) : `${PORTAL(locale)}/schedule`;
  const status = text(formData, "status", 12);
  const id = text(formData, "id", 60);
  if (!(VISIT_STATUSES as readonly string[]).includes(status) || !id) redirect(back);
  const visits = (await getDb()).collection<{ _id: string; hospitalId: string; caseId?: string | null; status: string }>("doctor_appointments");
  const visit = await visits.findOne({ _id: id, hospitalId: { $in: scope.ids } });
  if (!visit) redirect(back);
  await visits.updateOne({ _id: visit._id }, { $set: { status, updatedAt: new Date().toISOString() } });
  if (visit.caseId) await alertTeam(visit.caseId, `A doctor visit was marked ${status.replace("_", " ")} by the hospital (${name}).`).catch(() => undefined);
  redirect(`${back}${back.includes("?") ? "&" : "?"}ok=visit`);
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function portalProfileAction(formData: FormData) {
  const locale = localeOf(formData);
  const { name, scope } = await signedIn(locale);
  const hospitalId = text(formData, "hospitalId", 120);
  const page = `${PORTAL(locale)}/profile?h=${encodeURIComponent(hospitalId)}`;
  if (!scope.ids.includes(hospitalId)) redirect(`${PORTAL(locale)}/profile`);
  const value = (field: string, max: number) => text(formData, field, max) || null;
  const deskEmail = value("deskEmail", 160);
  if (deskEmail && !EMAIL.test(deskEmail)) redirect(`${page}&err=email`);
  const db = await getDb();
  const hospitals = db.collection<{ _id: string; name: string; internationalDesk?: Record<string, unknown> | null; onboarding?: { status?: string } | null }>("hospitals");
  const current = await hospitals.findOne({ _id: hospitalId }, { projection: { name: 1, internationalDesk: 1, "onboarding.status": 1 } });
  if (!current) redirect(`${PORTAL(locale)}/profile`);
  const desk = current.internationalDesk ?? {};
  const at = new Date().toISOString();
  await hospitals.updateOne({ _id: hospitalId }, {
    $set: {
      phone: value("phone", 40),
      emergencyPhone: value("emergencyPhone", 40),
      address: value("address", 300),
      pincode: value("pincode", 12),
      internationalDesk: {
        exists: deskEmail || value("deskPhone", 40) ? true : ((desk.exists as boolean | null | undefined) ?? null),
        contactName: value("deskName", 120),
        email: deskEmail,
        phone: value("deskPhone", 40),
        languages: Array.isArray(desk.languages) ? desk.languages : [],
      },
      "onboarding.updatedAt": at,
    },
    $push: { "onboarding.history": { $each: [{ at, status: current.onboarding?.status ?? "draft", by: `${name} (hospital portal)`, note: "Contact details updated by the hospital" }], $slice: -50 } },
  } as never);
  await alertTeamPlain(`Hospital contacts updated: ${current.name}`, [`${current.name} updated its contact and international desk details in the hospital portal (by ${name}).`]).catch(() => undefined);
  redirect(`${page}&ok=profile`);
}

export async function portalChangeRequestAction(formData: FormData) {
  const locale = localeOf(formData);
  const { name, scope } = await signedIn(locale);
  const hospitalId = text(formData, "hospitalId", 120);
  const request = text(formData, "request", 2000);
  const page = `${PORTAL(locale)}/profile?h=${encodeURIComponent(hospitalId)}`;
  const hospital = scope.hospitals.find((item) => item._id === hospitalId);
  if (!hospital) redirect(`${PORTAL(locale)}/profile`);
  if (!request || !allowHit(`hospital-portal-change:${hospitalId}`, 10, 60 * 60_000)) redirect(`${page}&err=request#change`);
  await alertTeamPlain(`Profile change requested: ${hospital.name}`, [`${hospital.name} asked for a change to its Shifain profile (by ${name}):`, "", request]);
  redirect(`${page}&ok=request#change`);
}