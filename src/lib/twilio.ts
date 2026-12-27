import "server-only";

/**
 * Twilio credentials, shared by SMS codes (sms.ts) and WhatsApp codes
 * (whatsapp.ts). The same account SalonHub uses works here: set
 * TWILIO_ACCOUNT_SID and either an API key (TWILIO_API_KEY_SID with
 * TWILIO_API_KEY_SECRET, as SalonHub has) or the account's TWILIO_AUTH_TOKEN.
 */

const env = (name: string) => process.env[name]?.trim() || "";

export function isTwilioConfigured(): boolean {
  return Boolean(env("TWILIO_ACCOUNT_SID") && ((env("TWILIO_API_KEY_SID") && env("TWILIO_API_KEY_SECRET")) || env("TWILIO_AUTH_TOKEN")));
}

export const twilioAccountSid = () => env("TWILIO_ACCOUNT_SID");

/** The Basic authorisation header: the API key when there is one, otherwise the account and its token. */
export function twilioAuthHeader(): string {
  const key = env("TWILIO_API_KEY_SID");
  const pair = key && env("TWILIO_API_KEY_SECRET") ? `${key}:${env("TWILIO_API_KEY_SECRET")}` : `${env("TWILIO_ACCOUNT_SID")}:${env("TWILIO_AUTH_TOKEN")}`;
  return `Basic ${Buffer.from(pair).toString("base64")}`;
}

/**
 * One form POST to a Twilio API, with a timeout. The parsed reply when Twilio
 * accepted it, otherwise null (and a log line with Twilio's error code, never
 * the credentials).
 */
export async function twilioPost<T = Record<string, unknown>>(url: string, form: Record<string, string>, label: string): Promise<{ status: number; body: T } | null> {
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: twilioAuthHeader(), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form).toString(),
    signal: AbortSignal.timeout(15_000),
  }).catch((error) => {
    console.error(`[shifain] twilio ${label} failed`, error);
    return null;
  });
  if (!response) return null;
  const body = (await response.json().catch(() => ({}))) as T & { code?: number; message?: string };
  if (!response.ok) {
    console.warn(`[shifain] twilio ${label} refused`, response.status, body?.code ?? "", String(body?.message ?? "").slice(0, 160));
    return { status: response.status, body };
  }
  return { status: response.status, body };
}
