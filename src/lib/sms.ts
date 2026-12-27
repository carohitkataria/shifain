import "server-only";
import { isTwilioConfigured, twilioAccountSid, twilioPost } from "./twilio";

/**
 * One-time codes by text message. Three ways, each optional, tried in this order:
 *
 *   MSG91 (Indian numbers only, about ₹0.15–0.25 a code). India requires every
 *   sender to be registered on DLT, with an approved OTP template. Set:
 *     MSG91_AUTH_KEY          — the auth key (MSG91 → API)
 *     MSG91_OTP_TEMPLATE_ID   — the approved OTP template's id; its text holds ##OTP##
 *
 *   Twilio Verify (every country, India included: Twilio carries the DLT
 *   registration). This is how SalonHub sends its codes, and the same Twilio
 *   account works here (twilio.ts). Verify makes the code itself and checks it
 *   (checkVerifyCode); the text reads "Your Shifain verification code is …",
 *   from the Verify service's name. Set, besides the Twilio credentials:
 *     TWILIO_VERIFY_SERVICE_SID  — a Verify service named Shifain
 *       (scripts/db/messaging-setup.mjs creates it)
 *
 *   Twilio Messages (a plain text from our own number, when Verify is not set
 *   up; India needs the DLT details for this). Set:
 *     TWILIO_MESSAGING_SERVICE_SID  — or TWILIO_FROM, a number or sender id
 *
 * For MSG91 and Messages we make the code (phone-codes.ts keeps its hash and checks it).
 */

/** How a code went out: we sent ours ("sent"), Twilio Verify sent its own ("verify"), or nothing went. */
export type SmsSend = "sent" | "verify" | false;

const isIndian = (digits: string) => digits.startsWith("91") && digits.length === 12;

export function isMsg91Configured(): boolean {
  return Boolean(process.env.MSG91_AUTH_KEY?.trim() && process.env.MSG91_OTP_TEMPLATE_ID?.trim());
}

export function isTwilioSmsConfigured(): boolean {
  return isTwilioConfigured() && Boolean(process.env.TWILIO_MESSAGING_SERVICE_SID?.trim() || process.env.TWILIO_FROM?.trim());
}

export function isTwilioVerifyConfigured(): boolean {
  return isTwilioConfigured() && Boolean(process.env.TWILIO_VERIFY_SERVICE_SID?.trim());
}

/** Whether a text message can reach this number (or any number, without one). */
export function canSendSms(digits?: string): boolean {
  if (isTwilioVerifyConfigured() || isTwilioSmsConfigured()) return true;
  return isMsg91Configured() && (digits === undefined || isIndian(digits));
}

async function viaMsg91(digits: string, code: string, ttlMinutes: number): Promise<boolean> {
  const url = new URL("https://control.msg91.com/api/v5/otp");
  url.searchParams.set("template_id", process.env.MSG91_OTP_TEMPLATE_ID!.trim());
  url.searchParams.set("mobile", digits);
  url.searchParams.set("otp", code);
  url.searchParams.set("otp_expiry", String(ttlMinutes));
  const response = await fetch(url, {
    method: "POST",
    headers: { authkey: process.env.MSG91_AUTH_KEY!.trim(), "Content-Type": "application/json" },
    body: "{}",
    signal: AbortSignal.timeout(15_000),
  }).catch((error) => {
    console.error("[shifain] msg91 send failed", error);
    return null;
  });
  if (!response) return false;
  const reply = (await response.json().catch(() => null)) as { type?: string; message?: string } | null;
  if (!response.ok || reply?.type !== "success") {
    console.warn("[shifain] msg91 refused", response.status, String(reply?.message ?? "").slice(0, 160));
    return false;
  }
  return true;
}

async function viaTwilio(digits: string, text: string): Promise<boolean> {
  const form: Record<string, string> = { To: `+${digits}`, Body: text };
  const service = process.env.TWILIO_MESSAGING_SERVICE_SID?.trim();
  if (service) form.MessagingServiceSid = service;
  else form.From = process.env.TWILIO_FROM!.trim();
  const reply = await twilioPost(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioAccountSid())}/Messages.json`, form, "sms");
  return Boolean(reply && reply.status < 300);
}

const verifyUrl = (path: string) => `https://verify.twilio.com/v2/Services/${encodeURIComponent(process.env.TWILIO_VERIFY_SERVICE_SID!.trim())}/${path}`;

async function viaVerify(digits: string): Promise<boolean> {
  const reply = await twilioPost<{ status?: string }>(verifyUrl("Verifications"), { To: `+${digits}`, Channel: "sms" }, "verify send");
  return Boolean(reply && reply.status < 300 && reply.body.status === "pending");
}

/**
 * Checks a code Twilio Verify sent. "approved" when it is right; "wrong" when
 * it is not (or that code is spent or expired: Twilio answers 404 then);
 * "error" when Twilio could not be asked, which costs the patient no try.
 */
export async function checkVerifyCode(digits: string, code: string): Promise<"approved" | "wrong" | "error"> {
  if (!isTwilioVerifyConfigured()) return "error";
  const reply = await twilioPost<{ status?: string }>(verifyUrl("VerificationCheck"), { To: `+${digits}`, Code: code.replace(/\s/g, "") }, "verify check");
  if (!reply) return "error";
  if (reply.status === 404) return "wrong";
  if (reply.status >= 300) return reply.status === 429 || reply.status >= 500 ? "error" : "wrong";
  return reply.body.status === "approved" ? "approved" : "wrong";
}

/**
 * Sends a code by SMS to an international number (digits only). "sent" when
 * our code went out, "verify" when Twilio Verify sent its own code (check it
 * with checkVerifyCode), false when nothing could send it.
 */
export async function sendSmsCode(digits: string, code: string, text: string, ttlMinutes = 10): Promise<SmsSend> {
  if (isIndian(digits) && isMsg91Configured()) {
    if (await viaMsg91(digits, code, ttlMinutes)) return "sent";
  }
  if (isTwilioVerifyConfigured() && (await viaVerify(digits))) return "verify";
  if (isTwilioSmsConfigured() && (await viaTwilio(digits, text))) return "sent";
  return false;
}
