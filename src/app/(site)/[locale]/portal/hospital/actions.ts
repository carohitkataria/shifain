"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { allowHit, recentHits, recordHit, slowdownMs } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-meta";
import { authenticate, endPartnerSession, startPartnerSession } from "@/lib/partner-auth";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";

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
