import "server-only";
import { readOr } from "./db";
import type { TranslatedLocale } from "./i18n";
import { storedText } from "./localize";
import { sourceKey } from "./page-translation-rules";

/**
 * Languages the server writes itself, from the stored translations, instead of
 * sending English for the browser to translate: search engines and slow phones
 * then get the real text at once. A sentence not stored yet is still sent in
 * English, and the page translator has it translated and stored as before.
 */
const SERVER_LOCALES: readonly TranslatedLocale[] = ["ar"];
const FRESH_MS = 5 * 60_000;
/** After a failed or empty read, look again soon rather than in five minutes. */
const RETRY_MS = 30_000;

let nextRead = 0;
let reading: Promise<void> | null = null;

async function read(): Promise<void> {
  const rows = await readOr<{ locale: TranslatedLocale; source: string; text: string }[]>([], (db) =>
    db
      .collection<{ locale: TranslatedLocale; source: string; text: string }>("translations")
      .find({ locale: { $in: [...SERVER_LOCALES] } }, { projection: { _id: 0, locale: 1, source: 1, text: 1 } })
      .toArray(),
  );
  nextRead = Date.now() + (rows.length ? FRESH_MS : RETRY_MS);
  // Keep what we have if the database was away.
  if (!rows.length) return;
  for (const locale of SERVER_LOCALES) {
    storedText.set(locale, new Map(rows.filter((row) => row.locale === locale).map((row) => [sourceKey(row.source), row.text])));
  }
}

/** Called before a page renders. Waits only for the first read; later ones happen behind the page. */
export async function loadServerTranslations(): Promise<void> {
  if (Date.now() >= nextRead) reading ??= read().finally(() => (reading = null));
  if (reading && storedText.size === 0) await reading;
}
