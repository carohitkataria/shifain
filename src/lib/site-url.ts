import type { Metadata } from "next";
import type { Locale } from "./i18n";

/** The site's one public address, without a trailing slash. */
export const siteRoot = () => (process.env.BASE_URL?.trim() || "https://shifain.com").replace(/\/+$/, "");

/** The full address of a public page: path is "" for the home page, else "/faq" and so on. */
export const pageUrl = (locale: Locale, path: string) => `${siteRoot()}/${locale}${path}`;

/**
 * The page's canonical tag: its own address in its own language, without www,
 * filters or a partner's ?ref= code. Without it Google guesses which copy is
 * the main one ("Duplicate without user-selected canonical"). Each page sets
 * its own: in the layout, every page below would inherit the home page's.
 */
export const canonical = (locale: Locale, path: string): Pick<Metadata, "alternates"> => ({
  alternates: { canonical: pageUrl(locale, path) },
});
