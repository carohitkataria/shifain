import { COUNTRIES } from "./countries";
import { TELEGRAM_FIRST } from "./journey-rules";

/**
 * How a one-time code reaches a mobile number, in the order the number's
 * country prefers. Pure rules, no sending: tested in scripts/test/phone-channels.test.mts.
 *
 *   India and the SMS countries  SMS, then WhatsApp, then Telegram
 *   Telegram countries (CIS)     Telegram, then SMS, then WhatsApp
 *   everywhere else              WhatsApp, then Telegram, then SMS
 *
 * Only the senders that are set up are tried; the first that accepts the code wins.
 */
export const PHONE_CHANNELS = ["sms", "whatsapp", "telegram"] as const;
export type PhoneChannel = (typeof PHONE_CHANNELS)[number];

/** Where people mostly verify by text message. */
export const SMS_FIRST = new Set(["IN", "US", "CA", "AU", "JP", "KR", "CN", "NP", "LK"]);

// Longest dialling prefix first, so "998" (Uzbekistan) wins over "99…" and "7" alone is Russia/Kazakhstan.
const PREFIXES = [...COUNTRIES.map((country) => ({ dial: country.dial, code: country.code })), { dial: "1", code: "US" }].sort((a, b) => b.dial.length - a.dial.length);

/** The country of an international number (digits only, with its country code), or null. */
export function countryOfNumber(digits: string): string | null {
  const clean = digits.replace(/\D/g, "");
  if (clean.length < 8) return null;
  return PREFIXES.find((prefix) => clean.startsWith(prefix.dial))?.code ?? null;
}

/** The order to try, for a country (ISO code) or an unknown one. */
export function phoneChannelOrder(country: string | null | undefined): PhoneChannel[] {
  const code = (country ?? "").toUpperCase();
  if (SMS_FIRST.has(code)) return ["sms", "whatsapp", "telegram"];
  if (TELEGRAM_FIRST.has(code)) return ["telegram", "sms", "whatsapp"];
  return ["whatsapp", "telegram", "sms"];
}

/** The order for this number, keeping only the senders that are set up. */
export function channelsForNumber(digits: string, available: Partial<Record<PhoneChannel, boolean>>): PhoneChannel[] {
  return phoneChannelOrder(countryOfNumber(digits)).filter((channel) => available[channel]);
}
