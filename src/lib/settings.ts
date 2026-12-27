import "server-only";
import { getDb, readOr } from "./db";

/**
 * The handful of switches that change how the business runs, kept in the
 * database rather than in environment variables so they can be turned without
 * a deploy. Anything that is a secret stays in the environment; anything that
 * is a decision lives here.
 */
export type SiteSettings = {
  /** When off, a case still opens — a coordinator plans it by hand. */
  plannerEnabled: boolean;
  /** Whether a plan may suggest somewhere to visit while the patient is here. */
  offerTourism: boolean;
  /** Where a notice goes when a new case or lead arrives. */
  opsEmail: string | null;
  /** Whether the public partner application form is accepting submissions. */
  partnerApplicationsOpen: boolean;
  /** The currency new offers and referrals start in. */
  defaultCurrency: string;
  /** How long a partner's referral of a patient blocks another partner's claim. */
  referralWindowDays: number;
  /**
   * "natural" speaks replies with ElevenLabs (paid per character, cached);
   * "device" uses the patient's phone or browser voice only (free).
   */
  voiceEngine: "natural" | "device";
  /** The ElevenLabs voice patients hear unless they pick another. */
  voiceId: string | null;
  /**
   * Hear patients through ElevenLabs even when their browser can transcribe
   * for free. Off by default; the browser's recogniser costs nothing.
   */
  serverListening: boolean;
  /**
   * Opening reports, payment links, adding family and changing contact details
   * need a sign-in this recent (hours); older, and a fresh code is asked for.
   */
  verifyWindowHours: number;
  updatedAt: string | null;
};

export const DEFAULT_SETTINGS: SiteSettings = {
  plannerEnabled: true,
  offerTourism: true,
  opsEmail: null,
  partnerApplicationsOpen: true,
  defaultCurrency: "USD",
  referralWindowDays: 180,
  voiceEngine: "natural",
  voiceId: null,
  serverListening: false,
  verifyWindowHours: 24,
  updatedAt: null,
};

const SETTINGS_ID = "site";

type Stored = Partial<SiteSettings> & { _id: string };

/**
 * Never throws and never blocks a render: a site whose settings document is
 * unreachable falls back to the defaults it shipped with, which are the same
 * values it would have had before anyone touched this page.
 */
export async function getSettings(): Promise<SiteSettings> {
  const stored = await readOr<Stored | null>(null, (db) =>
    db.collection<Stored>("site_settings").findOne({ _id: SETTINGS_ID }),
  );
  if (!stored) return { ...DEFAULT_SETTINGS };

  const merged = { ...DEFAULT_SETTINGS, ...stored, _id: undefined } as SiteSettings & {
    _id?: unknown;
  };
  delete merged._id;

  merged.verifyWindowHours = clampVerifyWindow(merged.verifyWindowHours);
  return merged;
}

/** Between one hour and a week. */
export function clampVerifyWindow(hours: number): number {
  if (!Number.isFinite(hours)) return DEFAULT_SETTINGS.verifyWindowHours;
  return Math.min(168, Math.max(1, Math.round(hours)));
}

export async function saveSettings(settings: Omit<SiteSettings, "updatedAt">): Promise<void> {
  const db = await getDb();
  await db.collection<Stored>("site_settings").updateOne(
    { _id: SETTINGS_ID },
    {
      $set: {
        ...settings,
        updatedAt: new Date().toISOString(),
      },
      // Files are kept for good now; the old "keep for N days" setting goes on the next save.
      $unset: { reportRetentionDays: "" },
    },
    { upsert: true },
  );
}

/**
 * Which environment variables this deployment has, without ever reading their
 * values. Shown on the settings page so a missing one is visible before it
 * becomes a support call.
 */
export type EnvCheck = { name: string; set: boolean; what: string; required: boolean };

export function environmentCheck(): EnvCheck[] {
  const has = (name: string) => Boolean(process.env[name]?.trim());
  return [
    { name: "MONGODB_URI", set: has("MONGODB_URI"), required: true, what: "The catalogue, cases and partners. Nothing works without it." },
    { name: "ADMIN_PASSWORD", set: has("ADMIN_PASSWORD"), required: true, what: "The password for this console." },
    { name: "ADMIN_SECRET", set: has("ADMIN_SECRET"), required: true, what: "Signs the console's session cookie." },
    { name: "PARTNER_SECRET", set: has("PARTNER_SECRET"), required: true, what: "Signs partner and patient session cookies." },
    { name: "ANTHROPIC_API_KEY", set: has("ANTHROPIC_API_KEY"), required: false, what: "The planner. Without it a case opens but no plan is drafted." },
    { name: "RESEND_API_KEY", set: has("RESEND_API_KEY"), required: false, what: "Sends sign-in and sign-up codes by email. Without it email sign-in cannot work." },
    { name: "MAIL_FROM", set: has("MAIL_FROM"), required: false, what: "The address those emails come from. Defaults to Shifain <no-reply@shifain.com>." },
    { name: "BASE_URL", set: has("BASE_URL"), required: false, what: "Used to build absolute links in emails and metadata." },
    { name: "MONGODB_DB", set: has("MONGODB_DB"), required: false, what: "Database name. Defaults to shifain." },
    { name: "SHIFAIN_NOINDEX", set: has("SHIFAIN_NOINDEX"), required: false, what: "Keeps search engines off a staging deployment." },
    { name: "TELEGRAM_BOT_TOKEN", set: has("TELEGRAM_BOT_TOKEN"), required: false, what: "Shared Telegram bot token (used when separate patient/partner tokens are not set)." },
    { name: "TELEGRAM_PATIENT_BOT_TOKEN", set: has("TELEGRAM_PATIENT_BOT_TOKEN"), required: false, what: "Patient-facing Telegram bot. Falls back to TELEGRAM_BOT_TOKEN." },
    { name: "TELEGRAM_PARTNER_BOT_TOKEN", set: has("TELEGRAM_PARTNER_BOT_TOKEN"), required: false, what: "Partner/doctor-facing Telegram bot. Falls back to TELEGRAM_BOT_TOKEN." },
    { name: "TELEGRAM_PATIENT_BOT_USERNAME", set: has("TELEGRAM_PATIENT_BOT_USERNAME"), required: false, what: "The patient bot's @username for “Message us on Telegram” and Telegram sign-in. Read from Telegram when not set." },
    { name: "OPS_EMAIL", set: has("OPS_EMAIL"), required: false, what: "Where “action needed” alerts go (failed plans, unsaved files) if no ops email is set in Settings." },
    { name: "GOOGLE_PLACES_API_KEY", set: has("GOOGLE_PLACES_API_KEY"), required: false, what: "Google Places API (New) key. Hospital pages show the live Google rating and review count for hospitals with a Google place ID. Restrict the key to the Places API and this server's IP." },
    { name: "ALERT_EMAIL", set: has("ALERT_EMAIL"), required: false, what: "Where error alerts go when no operations email is set under Site settings." },
    { name: "MSG91_AUTH_KEY", set: has("MSG91_AUTH_KEY"), required: false, what: "MSG91 auth key. With MSG91_OTP_TEMPLATE_ID, sign-in codes reach Indian numbers by SMS (India prefers SMS). Needs DLT registration." },
    { name: "MSG91_OTP_TEMPLATE_ID", set: has("MSG91_OTP_TEMPLATE_ID"), required: false, what: "The DLT-approved MSG91 OTP template id (its text holds ##OTP##)." },
    { name: "TWILIO_ACCOUNT_SID", set: has("TWILIO_ACCOUNT_SID"), required: false, what: "Twilio account (the one SalonHub uses). Sign-in codes go by SMS through Twilio Verify, and on WhatsApp through Twilio's WhatsApp sender." },
    { name: "TWILIO_API_KEY_SID", set: (has("TWILIO_API_KEY_SID") && has("TWILIO_API_KEY_SECRET")) || has("TWILIO_AUTH_TOKEN"), required: false, what: "Twilio API key and TWILIO_API_KEY_SECRET (as SalonHub has), or TWILIO_AUTH_TOKEN instead." },
    { name: "TWILIO_VERIFY_SERVICE_SID", set: has("TWILIO_VERIFY_SERVICE_SID"), required: false, what: "Twilio Verify service named Shifain: SMS codes to any country, India included (Twilio handles DLT). scripts/db/messaging-setup.mjs creates it." },
    { name: "TWILIO_WHATSAPP_OTP_CONTENT_SID", set: has("TWILIO_WHATSAPP_OTP_CONTENT_SID") && (has("TWILIO_WHATSAPP_NUMBER") || has("TWILIO_WHATSAPP_MESSAGING_SERVICE_SID")), required: false, what: "The approved WhatsApp authentication template on Twilio (HX…), with TWILIO_WHATSAPP_NUMBER (SalonHub's sender): codes on WhatsApp." },
    { name: "TWILIO_MESSAGING_SERVICE_SID", set: has("TWILIO_MESSAGING_SERVICE_SID") || has("TWILIO_FROM"), required: false, what: "Only without Twilio Verify: the Twilio Messaging Service that sends plain SMS (or set TWILIO_FROM to a number)." },
    { name: "TELEGRAM_GATEWAY_TOKEN", set: has("TELEGRAM_GATEWAY_TOKEN"), required: false, what: "Telegram Gateway API token (gateway.telegram.org). Sends mobile sign-in codes to the number's Telegram, about US$0.01 a delivered code, any country; WhatsApp is tried when the number has no Telegram." },
    { name: "WHATSAPP_ACCESS_TOKEN", set: has("WHATSAPP_ACCESS_TOKEN"), required: false, what: "WhatsApp Cloud API token. With WHATSAPP_PHONE_NUMBER_ID, patients can get sign-in codes on WhatsApp." },
    { name: "WHATSAPP_PHONE_NUMBER_ID", set: has("WHATSAPP_PHONE_NUMBER_ID"), required: false, what: "The WhatsApp Business number that sends sign-in codes." },
    { name: "WHATSAPP_OTP_TEMPLATE", set: has("WHATSAPP_OTP_TEMPLATE"), required: false, what: "Name of the approved Authentication template for sign-in codes (default shifain_login_code)." },
    { name: "ELEVENLABS_API_KEY", set: has("ELEVENLABS_API_KEY"), required: false, what: "Natural voices and server transcription. Without it the assistant speaks with the patient's device voice, for free." },
    { name: "GEMINI_API_KEY", set: has("GEMINI_API_KEY"), required: false, what: "Google Gemini for the voice conversation engine (free tier). Used when ANTHROPIC_API_KEY is not set." },
  ];
}
