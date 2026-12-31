import "server-only";
import { isTwilioConfigured, twilioAccountSid, twilioPost } from "./twilio";
import { whatsAppStopped } from "./whatsapp-consent";

/**
 * Sign-in codes on WhatsApp, through either of two senders. Both need an
 * approved template in WhatsApp's "Authentication" category (WhatsApp fixes
 * its wording: "<code> is your verification code", with a copy-code button);
 * scripts/db/messaging-setup.mjs creates and submits it.
 *
 * Twilio (SalonHub's WhatsApp sender; tried first). Besides the Twilio
 * credentials (twilio.ts), set:
 *   TWILIO_WHATSAPP_OTP_CONTENT_SID   — the approved authentication template (HX…)
 *   TWILIO_WHATSAPP_MESSAGING_SERVICE_SID, or TWILIO_WHATSAPP_NUMBER
 *     (the WhatsApp sender, "whatsapp:+…" or "+…")
 *
 * Meta's WhatsApp Cloud API directly. Set:
 *   WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID   (or SalonHub's
 *     META_WA_ACCESS_TOKEN, META_WA_PHONE_NUMBER_ID together with WHATSAPP_OTP_TEMPLATE)
 *   WHATSAPP_OTP_TEMPLATE     — the template's name (default shifain_login_code)
 *   WHATSAPP_OTP_LANGUAGE     — the language it was approved in (default en)
 *
 * Patients see the sending number's WhatsApp profile name: with SalonHub's
 * sender, that is SalonHub's name until Shifain has a sender of its own.
 */

const env = (name: string) => process.env[name]?.trim() || "";

function metaCredentials(): { token: string; phoneId: string } | null {
  if (env("WHATSAPP_ACCESS_TOKEN") && env("WHATSAPP_PHONE_NUMBER_ID")) return { token: env("WHATSAPP_ACCESS_TOKEN"), phoneId: env("WHATSAPP_PHONE_NUMBER_ID") };
  // SalonHub's names count only once a Shifain template is named: its token alone sends nothing of ours.
  if (env("META_WA_ACCESS_TOKEN") && env("META_WA_PHONE_NUMBER_ID") && env("WHATSAPP_OTP_TEMPLATE")) return { token: env("META_WA_ACCESS_TOKEN"), phoneId: env("META_WA_PHONE_NUMBER_ID") };
  return null;
}

/** The Twilio WhatsApp sender, as Twilio wants it: a messaging service, or "whatsapp:+…". */
function twilioSender(): { MessagingServiceSid: string } | { From: string } | null {
  if (env("TWILIO_WHATSAPP_MESSAGING_SERVICE_SID")) return { MessagingServiceSid: env("TWILIO_WHATSAPP_MESSAGING_SERVICE_SID") };
  const number = env("TWILIO_WHATSAPP_NUMBER").replace(/^whatsapp:/i, "").replace(/[^\d+]/g, "");
  if (!number) return null;
  return { From: `whatsapp:${number.startsWith("+") ? number : `+${number}`}` };
}

export const isTwilioWhatsAppConfigured = () => isTwilioConfigured() && Boolean(env("TWILIO_WHATSAPP_OTP_CONTENT_SID") && twilioSender());
export const isMetaWhatsAppConfigured = () => Boolean(metaCredentials());

export function isWhatsAppConfigured(): boolean {
  return isTwilioWhatsAppConfigured() || isMetaWhatsAppConfigured();
}

async function viaTwilio(digits: string, code: string): Promise<boolean> {
  const reply = await twilioPost(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioAccountSid())}/Messages.json`,
    { ...twilioSender()!, To: `whatsapp:+${digits}`, ContentSid: env("TWILIO_WHATSAPP_OTP_CONTENT_SID"), ContentVariables: JSON.stringify({ 1: code }) },
    "whatsapp send",
  );
  return Boolean(reply && reply.status < 300);
}

async function viaMeta(digits: string, code: string): Promise<boolean> {
  const { token, phoneId } = metaCredentials()!;
  const version = env("META_WA_API_VERSION") || "v21.0";
  const response = await fetch(`https://graph.facebook.com/${version}/${encodeURIComponent(phoneId)}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: digits,
      type: "template",
      template: {
        name: env("WHATSAPP_OTP_TEMPLATE") || "shifain_login_code",
        language: { code: env("WHATSAPP_OTP_LANGUAGE") || "en" },
        components: [
          { type: "body", parameters: [{ type: "text", text: code }] },
          // Authentication templates carry a copy-code button that needs the code too.
          { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] },
        ],
      },
    }),
    signal: AbortSignal.timeout(15_000),
  }).catch((error) => {
    console.error("[shifain] whatsapp send failed", error);
    return null;
  });
  if (!response?.ok) {
    if (response) console.error("[shifain] whatsapp send refused", response.status, (await response.text().catch(() => "")).slice(0, 300));
    return false;
  }
  return true;
}

/** Sends the code to an international number (digits only). True once a sender accepted it. */
export async function sendWhatsAppCode(digits: string, code: string): Promise<boolean> {
  // A number that replied STOP gets nothing on WhatsApp; the code goes by the next channel (SMS, Telegram).
  if (await whatsAppStopped(digits)) return false;
  if (isTwilioWhatsAppConfigured() && (await viaTwilio(digits, code))) return true;
  if (isMetaWhatsAppConfigured()) return viaMeta(digits, code);
  return false;
}
