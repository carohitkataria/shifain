"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  accountForPhone,
  currentPatient,
  ensureAccount,
  getPatientAccount,
  findCaseForSignIn,
  endPatientSession,
  pendingSignUp,
  requestEmailCode,
  requirePhoneForSignUp,
  revokeOtherSessions,
  startPatientEmailSession,
  startPatientSession,
  verifyEmailCode,
  type CodeRequest,
  type SignUpDetails,
} from "@/lib/patient-auth";
import { MIN_PASSWORD, checkPassword, setAccountPassword } from "@/lib/patient-password";
import { casesForEmail } from "@/lib/cases";
import { provenIdentity, sendCaseCode, verifyCaseCode } from "@/lib/case-codes";
import { canSendPhoneCodes, requestPhoneCode, spendPhoneCode, verifyPhoneCode, type PhoneCodeRequest } from "@/lib/phone-codes";
import { hashPassword } from "@/lib/password-hash";
import { allowHit } from "@/lib/rate-limit";
import { audit, type AuditMethod } from "@/lib/audit";
import { COUNTRIES } from "@/lib/countries";
import { CHANNELS, type ContactChannel } from "@/lib/journey-rules";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";
import { clientIpFrom } from "@/lib/request-meta";
import { clearPendingContact, setPendingContact } from "@/lib/pending-signin";

/** One sign-in attempt, for the admin sign-in log. */
const logSignIn = async (method: AuditMethod, ok: boolean, reference: string | null = null) =>
  audit({ session: "web", method, reference, result: ok ? "ok" : "failed", ip: await clientIp() });

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function localeOf(formData: FormData): Locale {
  const value = String(formData.get("locale") ?? "");
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

const field = (formData: FormData, name: string, max = 120) => String(formData.get(name) ?? "").trim().slice(0, max);

/**
 * Sign-in with a case number. Step one: the number and phone only find the
 * case, and a one-time code goes to a contact already on it (its Telegram,
 * WhatsApp or email) — never to the number typed here. The page says the
 * same whether or not anything matched. Step two: the code opens the account.
 * Five tries an hour per address.
 */
export async function patientLoginAction(formData: FormData) {
  const locale = localeOf(formData);
  const reference = field(formData, "reference", 40).toUpperCase();
  const code = field(formData, "code", 12);
  const page = `/${locale}/portal/patient/login`;
  const step = new URLSearchParams({ with: "reference", ref: reference });

  if (!allowHit(`case-signin:${await clientIp()}`, 5, 60 * 60_000)) {
    await audit({ session: "web", method: "case-code", reference, result: "limited", ip: await clientIp() });
    step.set("error", "slow");
    redirect(`${page}?${step.toString()}`);
  }

  if (code) {
    const verified = await verifyCaseCode(reference, code).catch(() => null);
    const proven = verified ? provenIdentity(verified.record, verified.via) : null;
    await logSignIn("case-code", Boolean(proven), reference);
    if (!proven) {
      step.set("sent", "1");
      step.set("error", "code");
      redirect(`${page}?${step.toString()}`);
    }
    if (proven.kind === "email") await startPatientEmailSession(proven.email);
    else await startPatientSession(proven.digits);
    redirect(`/${locale}/portal/patient`);
  }

  const record = await findCaseForSignIn(reference, field(formData, "phone", 40)).catch((error) => {
    console.error("[shifain] case sign-in lookup failed", error);
    return null;
  });
  const sent = record ? await sendCaseCode(record).catch(() => null) : null;
  await audit({ session: "web", method: "case-code", reference, result: record ? "sent" : "failed", ip: await clientIp() });
  // The case and number matched but nothing could carry a code: say so, and where to get help,
  // rather than "a code is on its way". (Both had to be right, so this tells a stranger nothing.)
  if (record && (sent?.status === "none" || sent?.status === "failed")) {
    step.set("error", "nochannel");
    redirect(`${page}?${step.toString()}`);
  }
  step.set("sent", "1");
  // Only in local development with nothing to send through: the code, so the flow can be tried.
  if (sent?.status === "dev") step.set("dev", sent.code);
  redirect(`${page}?${step.toString()}`);
}

export async function patientLogoutAction(formData: FormData) {
  const locale = localeOf(formData);
  await endPatientSession();
  redirect(`/${locale}/portal/patient/login`);
}

/** Signs this person out on every phone and computer, this one included. */
export async function patientLogoutEverywhereAction(formData: FormData) {
  const locale = localeOf(formData);
  const identity = await currentPatient().catch(() => null);
  if (identity) await revokeOtherSessions(identity, false).catch(() => endPatientSession());
  else await endPatientSession();
  redirect(`/${locale}/portal/patient/login`);
}

/** Where the code step lives, and what it says, after a code was asked for. */
async function afterCode(page: string, email: string, result: CodeRequest): Promise<string> {
  // The address waits in a short-lived cookie, not the URL (see pending-signin.ts).
  await setPendingContact({ email });
  const params = new URLSearchParams();
  if (result.status === "mail-failed") {
    params.set("error", "mail");
    return `${page}?${params.toString()}`;
  }
  params.set("sent", "1");
  // Only in local development with no mailer: the code, so the flow can be tried.
  if (result.status === "dev") params.set("dev", result.code);
  return `${page}?${params.toString()}`;
}

/**
 * Step one of email sign-in. The answer is the same whether or not we know the
 * address, so this page cannot be used to find out who is a patient here.
 */
export async function requestEmailCodeAction(formData: FormData) {
  const locale = localeOf(formData);
  const page = `/${locale}/portal/patient/login`;
  const email = field(formData, "email", 200).toLowerCase();
  if (!EMAIL.test(email)) redirect(`${page}?error=email`);

  const result = await requestEmailCode(email).catch((error): CodeRequest => {
    console.error("[shifain] could not issue a sign-in code", error);
    return { status: "mail-failed" };
  });
  redirect(`${await afterCode(page, email, result)}${resetting(formData) ? "&then=password" : ""}`);
}

/** Sign-up: basic details now, the account once the emailed code comes back. A case can follow any time. */
export async function signUpAction(formData: FormData) {
  const locale = localeOf(formData);
  const page = `/${locale}/portal/patient/signup`;
  const email = field(formData, "email", 200).toLowerCase();
  // The preferred language picked on the form; the account, the code email and the portal use it.
  const language = String(formData.get("language") ?? "");
  const preferred: Locale = isLocale(language) ? language : locale;
  const dialDigits = field(formData, "dial", 8).replace(/\D/g, "");
  const details: SignUpDetails = {
    firstName: field(formData, "firstName", 80),
    lastName: field(formData, "lastName", 80),
    address: field(formData, "address", 200),
    city: field(formData, "city", 80),
    postalCode: field(formData, "postalCode", 12).toUpperCase(),
    country: field(formData, "country", 80),
    dial: dialDigits ? `+${dialDigits}` : "",
    phone: field(formData, "phone", 30).replace(/[^\d\s()-]/g, "").trim(),
    locale: preferred,
  };
  const channels = [...new Set(formData.getAll("channels").map(String))].filter((value): value is ContactChannel => (CHANNELS as readonly string[]).includes(value));
  if (channels.length) {
    details.channels = channels;
    const main = String(formData.get("main") ?? "");
    details.mainChannel = channels.includes(main as ContactChannel) ? (main as ContactChannel) : channels[0];
  }
  // Required: female, male, or "prefer not to say" (stored as no gender).
  const gender = String(formData.get("gender") ?? "");
  if (gender === "male" || gender === "female") details.gender = gender;
  // The password the account opens with, chosen here; kept only as a hash until the codes come back.
  const password = String(formData.get("password") ?? "").slice(0, 200);
  const passwordAgain = String(formData.get("passwordAgain") ?? "").slice(0, 200);
  if (password.length < MIN_PASSWORD) redirect(`${page}?error=password-short`);
  if (password !== passwordAgain) redirect(`${page}?error=password-mismatch`);
  const known = details.country === "Other" || COUNTRIES.some((country) => country.name === details.country);
  const agreed = formData.get("agree") === "yes";
  const address = Boolean(details.address && details.city && /^[A-Z0-9][A-Z0-9 -]{1,11}$/.test(details.postalCode ?? ""));
  if (
    !details.firstName ||
    !["male", "female", "unspecified"].includes(gender) ||
    !address ||
    !known ||
    !details.dial ||
    details.phone.replace(/\D/g, "").length < 5 ||
    !EMAIL.test(email) ||
    !agreed
  ) {
    redirect(`${page}?error=details`);
  }

  const result = await requestEmailCode(email, details, await hashPassword(password)).catch((error): CodeRequest => {
    console.error("[shifain] could not issue a sign-up code", error);
    return { status: "mail-failed" };
  });
  // The code step, and the portal after it, open in the preferred language.
  let next = await afterCode(`/${preferred}/portal/patient/signup`, email, result);
  // The mobile number is proved too, by a code sent the way its country prefers (SMS, WhatsApp or
  // Telegram). Text messages cost money, so a few per network an hour; if no code can go, the email code alone opens the account.
  if (result.status !== "mail-failed" && canSendPhoneCodes() && allowHit(`signup-phone-ip:${await clientIp()}`, 5, 60 * 60_000)) {
    const phone = await requestPhoneCode(`${details.dial}${details.phone}`, { signUp: true }).catch((error): PhoneCodeRequest => {
      console.error("[shifain] could not issue a sign-up phone code", error);
      return { status: "failed" };
    });
    if (phone.status === "sent" || phone.status === "dev") {
      await requirePhoneForSignUp(email);
      next += `&pc=1${phone.status === "sent" && phone.via ? `&via=${phone.via}` : ""}${phone.status === "dev" ? `&pdev=${phone.code}` : ""}`;
    }
  }
  redirect(next);
}

/**
 * The sign-up's code step: the email code, and the mobile code when one went
 * out. The mobile code is checked first without being spent, so a wrong email
 * code does not cost it; the account opens, with the password chosen on the
 * form, only once both are right.
 */
export async function verifySignUpAction(formData: FormData) {
  const locale = localeOf(formData);
  const email = field(formData, "email", 200);
  const page = `/${locale}/portal/patient/signup`;
  const pending = await pendingSignUp(email).catch(() => null);
  const again = (error: string) => `${page}?sent=1${pending?.phoneCheck ? "&pc=1" : ""}&error=${error}`;
  let phoneVerified = false;
  if (pending?.phoneCheck) {
    const ok = await verifyPhoneCode(pending.phone, field(formData, "phoneCode", 12), { consume: false }).catch(() => null);
    if (!ok) {
      await logSignIn("email-code", false);
      await setPendingContact({ email });
      redirect(again("phone-code"));
    }
    phoneVerified = true;
  }
  const verified = await verifyEmailCode(email, field(formData, "code", 12), { phoneVerified }).catch((error) => {
    console.error("[shifain] could not check a sign-up code", error);
    return null;
  });
  await logSignIn("email-code", Boolean(verified));
  if (!verified) {
    await setPendingContact({ email });
    redirect(again("code"));
  }
  if (pending?.phoneCheck) await spendPhoneCode(pending.phone).catch(() => undefined);
  await clearPendingContact();
  await startPatientEmailSession(verified);
  redirect(`/${locale}/portal/patient?welcome=1`);
}

export async function verifyEmailCodeAction(formData: FormData) {
  const locale = localeOf(formData);
  const email = field(formData, "email", 200);
  const code = field(formData, "code", 12);
  const page = formData.get("from") === "signup" ? `/${locale}/portal/patient/signup` : `/${locale}/portal/patient/login`;

  const verified = await verifyEmailCode(email, code).catch((error) => {
    console.error("[shifain] could not check a sign-in code", error);
    return null;
  });
  await logSignIn("email-code", Boolean(verified));
  if (!verified) {
    await setPendingContact({ email });
    redirect(`${page}?sent=1&error=code${resetting(formData) ? "&then=password" : ""}`);
  }

  await clearPendingContact();
  await startPatientEmailSession(verified);
  if (resetting(formData)) redirect(SET_PASSWORD(locale));
  redirect(`/${locale}/portal/patient${formData.get("from") === "signup" ? "?welcome=1" : ""}`);
}

/** "Forgot password?" is a one-time-code sign-in that ends on Settings, where a new password is set. */
const resetting = (formData: FormData) => formData.get("then") === "password";
const SET_PASSWORD = (locale: Locale) => `/${locale}/portal/patient/settings?set=password#password`;

async function clientIp(): Promise<string> {
  const list = await headers();
  return clientIpFrom(list);
}

/**
 * The main sign-in: one field for an email address or a mobile number, and a password. Wrong
 * address, no password set yet and wrong password all get the same answer.
 * Ten tries per account and thirty per network in fifteen minutes.
 */
export async function passwordLoginAction(formData: FormData) {
  const locale = localeOf(formData);
  const page = `/${locale}/portal/patient/login?`;
  // Mobile mode sends the country code apart from the number.
  const dial = field(formData, "dial", 6).replace(/\D/g, "");
  const typed = field(formData, "identifier", 200);
  // A number typed whole ("+998…") already has its code; a local one loses its trunk 0.
  const identifier = dial && !typed.includes("@") && !typed.startsWith("+") ? `+${dial}${typed.replace(/^0+/, "")}` : typed;
  const password = String(formData.get("password") ?? "").slice(0, 200);
  const remember = formData.get("remember") === "yes";
  const keep = `id=${encodeURIComponent(identifier)}`;
  if (!identifier || !password) redirect(`${page}error=password&${keep}`);

  const ip = await clientIp();
  if (!allowHit(`pw-id:${identifier.toLowerCase()}`, 10, 15 * 60_000) || !allowHit(`pw-ip:${ip}`, 30, 15 * 60_000)) {
    await audit({ session: "web", method: "password", reference: null, result: "limited", ip });
    redirect(`${page}error=slow&${keep}`);
  }
  const account = await checkPassword(identifier, password).catch((error) => {
    console.error("[shifain] password sign-in failed", error);
    return null;
  });
  await logSignIn("password", Boolean(account));
  if (!account) redirect(`${page}error=password&${keep}`);

  await startPatientEmailSession(account.email, { remember });
  redirect(`/${locale}/portal/patient`);
}

/** Phone code (Telegram Gateway, else WhatsApp), step one. A number we do not know gets the same "sent" as one we do. */
export async function requestPhoneCodeAction(formData: FormData) {
  const locale = localeOf(formData);
  const page = `/${locale}/portal/patient/login`;
  const phone = field(formData, "phone", 30);
  const then = resetting(formData) ? "&then=password" : "";
  if (!allowHit(`otp-ip:${await clientIp()}`, 12, 15 * 60_000)) redirect(`${page}?otp=whatsapp&error=slow${then}`);

  const result = await requestPhoneCode(phone).catch((error): PhoneCodeRequest => {
    console.error("[shifain] could not issue a WhatsApp code", error);
    return { status: "failed" };
  });
  if (result.status === "invalid") redirect(`${page}?otp=whatsapp&error=phone${then}`);
  await setPendingContact({ phone });
  if (result.status === "failed") redirect(`${page}?otp=whatsapp&error=whatsapp${then}`);
  const params = new URLSearchParams({ otp: "whatsapp", sent: "1" });
  // Where it went, when we know: the code screen then says "Check Telegram" or "Check WhatsApp".
  if (result.status === "sent" && result.via) params.set("via", result.via);
  if (result.status === "dev") params.set("dev", result.code);
  redirect(`${page}?${params.toString()}${then}`);
}

/** WhatsApp code, step two: into the account with that number, or the cases opened with it. */
export async function verifyPhoneCodeAction(formData: FormData) {
  const locale = localeOf(formData);
  const phone = field(formData, "phone", 30);
  const code = field(formData, "code", 12);
  const verified = await verifyPhoneCode(phone, code).catch((error) => {
    console.error("[shifain] could not check a WhatsApp code", error);
    return null;
  });
  await logSignIn("phone-code", Boolean(verified));
  if (!verified) {
    await setPendingContact({ phone });
    redirect(`/${locale}/portal/patient/login?otp=whatsapp&sent=1&error=code${resetting(formData) ? "&then=password" : ""}`);
  }
  await clearPendingContact();
  const account = await accountForPhone(verified).catch(() => null);
  if (account) await startPatientEmailSession(account.email);
  else await startPatientSession(verified);
  if (resetting(formData)) redirect(SET_PASSWORD(locale));
  redirect(`/${locale}/portal/patient`);
}

/** Set or change the password, from Settings — also where "Forgot password?" ends, signed in by a one-time code. */
export async function setPasswordAction(formData: FormData) {
  const locale = localeOf(formData);
  const page = `/${locale}/portal/patient/settings`;
  const identity = await currentPatient().catch(() => null);
  if (!identity) redirect(`/${locale}/portal/patient/login`);
  let account =
    identity.kind === "email" ? await getPatientAccount(identity.email).catch(() => null) : await accountForPhone(identity.digits).catch(() => null);
  // Signed in by an email code but never signed up (the case came from the enquiry form): the
  // address is proven, so the account is made from their latest case. Not for a phone sign-in —
  // an email typed into a form proves nothing about who owns it.
  if (!account && identity.kind === "email") {
    const latest = (await casesForEmail(identity.email).catch(() => []))[0];
    if (latest) {
      await ensureAccount(identity.email, latest.patient.name, latest.locale, { country: latest.patient.country, phone: latest.patient.phone }).catch(() => undefined);
      account = await getPatientAccount(identity.email).catch(() => null);
    }
  }
  if (!account) redirect(`${page}?error=noaccount#password`);

  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < MIN_PASSWORD || password.length > 200) redirect(`${page}?error=short#password`);
  if (password !== confirm) redirect(`${page}?error=mismatch#password`);

  await setAccountPassword(account.email, password);
  // A new password ends every other session: a lost phone stays signed in no longer.
  await revokeOtherSessions(identity, true).catch((error) => console.error("[shifain] could not end other sessions", error));
  redirect(`${page}?done=password#password`);
}
