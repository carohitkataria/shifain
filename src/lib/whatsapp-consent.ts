import "server-only";
import { getDb } from "./db";
import { keyedHash, normalisePhone } from "./patient-auth";

/**
 * Who agreed to WhatsApp messages from Shifain, and who asked us to stop.
 *
 * - A visitor ticks the separate, unticked box on a form: we keep the date and
 *   time, the wording they saw and its version, and where they ticked it.
 * - "STOP" (a reply on WhatsApp, an email, or a coordinator noting it) stops
 *   them: the server sends no WhatsApp message to that number again (sign-in
 *   codes go by SMS or Telegram instead) and the console's WhatsApp buttons
 *   for it are switched off. "START", or ticking the box again, restarts.
 *
 * The number is stored only as a keyed hash: the record says what was agreed,
 * not whose number it is, so it can outlive a deletion request and still keep
 * a stopped number stopped.
 */
export const WHATSAPP_CONSENT_VERSION = "whatsapp-v1-2026-12-31";
export const WHATSAPP_CONSENT_WORDING = "I agree to receive messages from Shifain on WhatsApp about my enquiry. I can reply STOP at any time.";

export type WhatsAppConsentStatus = "agreed" | "stopped" | "none";
export type WhatsAppStopVia = "whatsapp-reply" | "email" | "staff" | "deletion";
type Event = { at: string; event: "agreed" | "stopped" | "restarted"; source?: string; via?: WhatsAppStopVia; version?: string; wording?: string; locale?: string };

export type WhatsAppConsentRecord = {
  _id: string;
  status: Exclude<WhatsAppConsentStatus, "none">;
  agreedAt: string | null;
  version: string | null;
  wording: string | null;
  source: string | null;
  stoppedAt: string | null;
  stoppedVia: WhatsAppStopVia | null;
  history: Event[];
  updatedAt: string;
};

const COLLECTION = "whatsapp_consents";
const keyOf = (phone: string) => {
  const digits = normalisePhone(phone);
  return digits.length >= 8 ? keyedHash(`whatsapp:${digits}`) : null;
};
const consents = async () => (await getDb()).collection<WhatsAppConsentRecord>(COLLECTION);

/** True for a form's ticked box ("yes", "on", true). */
export const tickedWhatsApp = (value: unknown) => value === true || value === "yes" || value === "on" || value === "true";

/** Records a ticked box. Ticking it again after STOP restarts messages: the person asked for them. */
export async function recordWhatsAppConsent(phone: string, source: string, locale?: string): Promise<boolean> {
  const _id = keyOf(phone);
  if (!_id) return false;
  // The same agreement again (a form saved twice) changes nothing: the first tick's time stands.
  const existing = await (await consents()).findOne({ _id }, { projection: { status: 1, version: 1 } });
  if (existing?.status === "agreed" && existing.version === WHATSAPP_CONSENT_VERSION) return true;
  const at = new Date().toISOString();
  await (await consents()).updateOne(
    { _id },
    {
      $set: { status: "agreed", agreedAt: at, version: WHATSAPP_CONSENT_VERSION, wording: WHATSAPP_CONSENT_WORDING, source, stoppedAt: null, stoppedVia: null, updatedAt: at },
      $push: { history: { $each: [{ at, event: "agreed", source, version: WHATSAPP_CONSENT_VERSION, wording: WHATSAPP_CONSENT_WORDING, ...(locale ? { locale } : {}) }], $slice: -50 } },
    },
    { upsert: true },
  );
  return true;
}

/** STOP: no more WhatsApp messages to this number. */
export async function stopWhatsApp(phone: string, via: WhatsAppStopVia): Promise<boolean> {
  const _id = keyOf(phone);
  if (!_id) return false;
  const at = new Date().toISOString();
  await (await consents()).updateOne(
    { _id },
    {
      $set: { status: "stopped", stoppedAt: at, stoppedVia: via, updatedAt: at },
      $setOnInsert: { agreedAt: null, version: null, wording: null, source: null },
      $push: { history: { $each: [{ at, event: "stopped", via }], $slice: -50 } },
    },
    { upsert: true },
  );
  return true;
}

/** START: messages may go again (only to someone who had agreed or replies START themselves). */
export async function restartWhatsApp(phone: string, source: string): Promise<boolean> {
  const _id = keyOf(phone);
  if (!_id) return false;
  const at = new Date().toISOString();
  await (await consents()).updateOne(
    { _id },
    {
      $set: { status: "agreed", agreedAt: at, version: WHATSAPP_CONSENT_VERSION, wording: "Replied START on WhatsApp.", source, stoppedAt: null, stoppedVia: null, updatedAt: at },
      $push: { history: { $each: [{ at, event: "restarted", source }], $slice: -50 } },
    },
    { upsert: true },
  );
  return true;
}

export async function whatsAppConsent(phone: string): Promise<WhatsAppConsentRecord | null> {
  const _id = keyOf(phone);
  if (!_id) return null;
  return (await consents()).findOne({ _id }).catch(() => null);
}

/** Whether this number said STOP. Unreadable store: treat as not stopped, so a sign-in code still arrives. */
export async function whatsAppStopped(phone: string): Promise<boolean> {
  return (await whatsAppConsent(phone).catch(() => null))?.status === "stopped";
}
