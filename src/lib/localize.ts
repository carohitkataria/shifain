import type { L } from "./content-types";
import type { Locale } from "./i18n";
import { toUzCyrillic } from "./uz-cyrillic";

/**
 * Stored translations by language and English sentence, filled on the server
 * only (server-translations.ts). Empty in the browser, where the page
 * translator does this work.
 */
export const storedText = new Map<Locale, Map<string, string>>();

/**
 * Reads a localized string, falling back to English when a translation is
 * blank. Cyrillic Uzbek is made from the Latin; the translated languages
 * (Arabic, French, …) render the English, which the page translator replaces.
 */
export function t(value: L | undefined, locale: Locale): string {
  if (!value) return "";
  if (locale === "oz") {
    const latin = value.uz;
    return latin && latin.trim().length > 0 ? toUzCyrillic(latin) : (value.en ?? "");
  }
  const text = (value as Partial<Record<Locale, string>>)[locale];
  if (text && text.trim().length > 0) return text;
  const english = value.en ?? "";
  return storedText.get(locale)?.get(english.replace(/\s+/g, " ").trim()) ?? english;
}
