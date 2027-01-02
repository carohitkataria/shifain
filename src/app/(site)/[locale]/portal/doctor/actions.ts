"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { allowHit, recentHits, recordHit, slowdownMs } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-meta";
import { authenticate, currentPartner, endPartnerSession, startPartnerSession } from "@/lib/partner-auth";
import { hasSomethingToPlanFrom, readIntake } from "@/lib/intake";
import { openCase } from "@/lib/case-flow";
import type { PartnerApplication } from "@/lib/partners";
import { attributeCase } from "@/lib/referrals";
import { getSettings } from "@/lib/settings";
import { getDb } from "@/lib/db";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";
import { recordWhatsAppConsent, tickedWhatsApp } from "@/lib/whatsapp-consent";

const WINDOW = 15 * 60_000;

function localeOf(formData: FormData): Locale {
  const value = String(formData.get("locale") ?? "");
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

export async function doctorLoginAction(formData: FormData) {
  const locale = localeOf(formData);
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const password = String(formData.get("password") ?? "").slice(0, 200);
  // The same limits as the team's sign-in: hard per address, a growing pause per account.
  const ip = clientIpFrom(await headers());
  if (!allowHit(`doctor-ip-id:${ip}:${email}`, 10, WINDOW) || !allowHit(`doctor-ip:${ip}`, 30, WINDOW)) {
    redirect(`/${locale}/portal/doctor/login?error=slow`);
  }
  const wait = slowdownMs(recentHits(`doctor-fail:${email}`, WINDOW));
  if (wait) await new Promise((resolve) => setTimeout(resolve, wait));

  const user = await authenticate(email, password).catch((error) => {
    console.error("[shifain] partner sign-in failed", error);
    return null;
  });

  if (!user || user.role !== "doctor") {
    recordHit(`doctor-fail:${email}`, WINDOW);
    redirect(`/${locale}/portal/doctor/login?error=1`);
  }

  await startPartnerSession(user);
  redirect(`/${locale}/portal/doctor`);
}

export async function doctorLogoutAction(formData: FormData) {
  const locale = localeOf(formData);
  await endPartnerSession();
  redirect(`/${locale}/portal/doctor/login`);
}

/**
 * A referral is the same pipeline as a patient upload, attributed to the
 * referring doctor so their dashboard can follow it.
 */
export async function referPatientAction(formData: FormData) {
  const locale = localeOf(formData);
  const doctor = await currentPartner();
  if (!doctor || doctor.role !== "doctor") redirect(`/${locale}/portal/doctor/login`);

  const name = (
    [formData.get("prefix"), formData.get("firstName"), formData.get("lastName")]
      .map((v) => String(v ?? "").trim())
      .filter(Boolean)
      .join(" ") || String(formData.get("name") ?? "").trim()
  ).trim();
  const country = String(formData.get("country") ?? "").trim();
  const dial = String(formData.get("dial") ?? "").trim();
  const local = String(formData.get("phone") ?? "").trim();
  const phone = [dial, local].filter(Boolean).join(" ").trim();
  if (!name || !phone || !country) redirect(`/${locale}/portal/doctor?error=1#refer`);
  // The patient has to have agreed to being referred and to their records being shared.
  if (formData.get("consent") !== "on") redirect(`/${locale}/portal/doctor?error=consent#refer`);

  const intake = await readIntake(formData);
  if (intake.tooLarge || !hasSomethingToPlanFrom(intake)) {
    redirect(`/${locale}/portal/doctor?error=1#refer`);
  }

  const email = String(formData.get("email") ?? "").trim().toLowerCase() || null;

  const record = await openCase({
    locale,
    patient: { name, phone, country, email },
    intake,
    source: "partner-portal",
    referredBy: doctor._id,
  });

  // The commercial side opens with the case, but never blocks it.
  await attributeCase({ record, partner: doctor, channel: "portal", by: doctor._id });

  redirect(`/${locale}/plan/${record._id}`);
}

/**
 * A doctor abroad asking to refer patients to us. Anyone can post this form,
 * so it only ever writes an application — never a login. Approval happens by
 * hand in the console, where the registration number can be checked first.
 */
/** How often the public partner application may be sent, and how long each free-text field may be. */
const APPLY_LIMIT = { perAddress: 5, siteWide: 200, windowMs: 60 * 60_000 };
const APPLY_FIELD_MAX: Record<string, number> = { phone: 40, city: 80, clinic: 160, specialty: 120, registrationNumber: 80, note: 2_000 };

export async function applyToPartnerAction(formData: FormData) {
  const locale = localeOf(formData);
  const apply = `/${locale}/portal/doctor/apply`;

  const settings = await getSettings();
  if (!settings.partnerApplicationsOpen) redirect(`${apply}?error=closed`);

  // A public form: cap how often one address may send it, and how much each field may carry.
  const ip = clientIpFrom(await headers());
  if (!allowHit(`partner-apply:${ip}`, APPLY_LIMIT.perAddress, APPLY_LIMIT.windowMs) || !allowHit("partner-apply:site", APPLY_LIMIT.siteWide, APPLY_LIMIT.windowMs)) {
    redirect(`${apply}?error=slow`);
  }

  const cap = (key: string, max: number) => String(formData.get(key) ?? "").trim().slice(0, max);
  const name = cap("name", 120);
  const email = cap("email", 200).toLowerCase();
  const country = cap("country", 80);
  if (!name || !email || !country) redirect(`${apply}?error=missing`);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) redirect(`${apply}?error=missing`);

  const text = (key: string) => cap(key, APPLY_FIELD_MAX[key] ?? 200) || null;
  const patients = Number(cap("patientsPerYear", 12));

  const db = await getDb();
  const applications = db.collection<PartnerApplication>("partner_applications");

  // A second application from the same address is not a new one — it is the
  // same doctor wondering whether the first arrived.
  const existing = await applications.findOne({ email });
  if (existing && existing.status !== "declined") redirect(`${apply}?sent=1`);

  if (text("phone") && tickedWhatsApp(formData.get("whatsappConsent"))) {
    await recordWhatsAppConsent(String(text("phone")), "doctor-application", locale).catch((error) => console.error("[shifain] could not record WhatsApp consent", error));
  }
  await applications.insertOne({
    _id: `app-${crypto.randomUUID().slice(0, 12)}`,
    name,
    email,
    phone: text("phone"),
    country,
    city: text("city"),
    clinic: text("clinic"),
    specialty: text("specialty"),
    registrationNumber: text("registrationNumber"),
    patientsPerYear: Number.isFinite(patients) && patients > 0 ? Math.round(patients) : null,
    note: text("note"),
    status: "new",
    decidedAt: null,
    decidedBy: null,
    partnerUserId: null,
    createdAt: new Date().toISOString(),
  });

  redirect(`${apply}?sent=1`);
}
