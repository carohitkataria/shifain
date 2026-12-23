import "server-only";

/**
 * One-time codes by text message. Two providers, each optional:
 *
 *   MSG91 (Indian numbers, about ₹0.15–0.25 a code). India requires every
 *   sender to be registered on DLT, with an approved OTP template; MSG91 walks
 *   you through it. Set:
 *     MSG91_AUTH_KEY          — the auth key (MSG91 → API)
 *     MSG91_OTP_TEMPLATE_ID   — the approved OTP template's id; its text holds ##OTP##
 *
 *   Twilio (every other country, and India too if MSG91 is not set up; Twilio
 *   also needs the DLT details for India). Set:
 *     TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN
 *     TWILIO_MESSAGING_SERVICE_SID  — or TWILIO_FROM, a number or sender id
 *
 * We make the code (phone-codes.ts keeps its hash and checks it); the provider only carries it.
 */

const isIndian = (digits: string) => digits.startsWith("91") && digits.length === 12;

export function isMsg91Configured(): boolean {
  return Boolean(process.env.MSG91_AUTH_KEY?.trim() && process.env.MSG91_OTP_TEMPLATE_ID?.trim());
}

export function isTwilioSmsConfigured(): boolean {
  return Boolean(process.env.TWILIO_ACCOUNT_SID?.trim() && process.env.TWILIO_AUTH_TOKEN?.trim() && (process.env.TWILIO_MESSAGING_SERVICE_SID?.trim() || process.env.TWILIO_FROM?.trim()));
}

/** Whether a text message can reach this number (or any number, without one). */
export function canSendSms(digits?: string): boolean {
  if (isTwilioSmsConfigured()) return true;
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
  const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
  const form = new URLSearchParams({ To: `+${digits}`, Body: text });
  const service = process.env.TWILIO_MESSAGING_SERVICE_SID?.trim();
  if (service) form.set("MessagingServiceSid", service);
  else form.set("From", process.env.TWILIO_FROM!.trim());
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN!.trim()}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
    signal: AbortSignal.timeout(15_000),
  }).catch((error) => {
    console.error("[shifain] twilio send failed", error);
    return null;
  });
  if (!response) return false;
  if (!response.ok) {
    const reply = (await response.json().catch(() => null)) as { code?: number; message?: string } | null;
    console.warn("[shifain] twilio refused", response.status, reply?.code ?? "", String(reply?.message ?? "").slice(0, 160));
    return false;
  }
  return true;
}

/** Sends the code by SMS to an international number (digits only). True once a provider accepted it. */
export async function sendSmsCode(digits: string, code: string, text: string, ttlMinutes = 10): Promise<boolean> {
  if (isIndian(digits) && isMsg91Configured()) {
    if (await viaMsg91(digits, code, ttlMinutes)) return true;
  }
  return isTwilioSmsConfigured() ? viaTwilio(digits, text) : false;
}
