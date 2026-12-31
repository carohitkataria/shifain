import Link from "next/link";
import { Logo } from "./Logo";
import { t } from "@/lib/localize";
import { localeHref } from "@/lib/href";
import { brandOwnershipLine, copyrightLine } from "@/lib/company";
import type { SiteContent } from "@/lib/content-types";
import type { Locale } from "@/lib/i18n";

/** Dark footer with the tricolour rule above it, as in the design. */
const FAQ_LINK = { id: "faq", label: { en: "Visa & FAQ", ru: "Виза и вопросы", uz: "Viza va savollar" }, href: "/faq" };

/** The legal pages, whatever href the stored footer still has for them (it shipped with "#"). */
const LEGAL: Record<string, string> = { fl11: "/privacy", fl12: "/terms" };

/** The company pages every footer carries, whatever the editor has done to the columns. */
const ABOUT_LINK = { id: "fl-about", label: { en: "About Shifain", ru: "О Shifain", uz: "Shifain haqida" }, href: "/about" };
const COMPANY_LINKS = [
  { id: "fl-contact", label: { en: "Contact", ru: "Контакты", uz: "Aloqa" }, href: "/contact" },
  { id: "fl-deletion", label: { en: "Data deletion", ru: "Удаление данных", uz: "Ma'lumotlarni o'chirish" }, href: "/data-deletion" },
];

type FooterLink = SiteContent["footer"]["columns"][number]["links"][number];

/** A footer link as it should be today: legal links go to their pages; the hospital portal is not open yet. */
function liveLink(link: FooterLink): FooterLink | null {
  if (/\/portal\/hospital/.test(link.href)) return null;
  // The partner section moved from the homepage to its own page.
  if (/#partners$/.test(link.href)) return { ...link, href: "/partners" };
  // "About Shifain" used to scroll to the footer; it has its own page now.
  if (link.id === "fl9" || /(^|\/)#about$/.test(link.href)) return { ...link, href: "/about" };
  const legal = LEGAL[link.id] ?? (/privacy/i.test(link.label.en ?? "") ? "/privacy" : /terms/i.test(link.label.en ?? "") ? "/terms" : null);
  if (legal && (!link.href || link.href === "#")) return { ...link, href: legal };
  return link;
}

export function Footer({ content, locale }: { content: SiteContent; locale: Locale }) {
  // The FAQ page is always linked, whatever the editor has done to the columns.
  const columns = content.footer.columns
    .map((column, index) =>
      index === 0 && !content.footer.columns.some((one) => one.links.some((link) => link.href.includes("/faq"))) ? { ...column, links: [...column.links, FAQ_LINK] } : column,
    )
    .map((column) => ({ ...column, links: column.links.map(liveLink).filter((link): link is FooterLink => Boolean(link)) }));
  // About, contact and data deletion sit with the legal pages (or in the last column).
  const withPrivacy = columns.findIndex((column) => column.links.some((link) => link.href === "/privacy"));
  const legalColumn = withPrivacy >= 0 ? withPrivacy : columns.length - 1;
  if (legalColumn >= 0) {
    const column = columns[legalColumn];
    const has = (href: string) => columns.some((one) => one.links.some((link) => link.href === href));
    const extra = [...(has("/about") ? [] : [ABOUT_LINK]), ...COMPANY_LINKS.filter((link) => !has(link.href))];
    columns[legalColumn] = { ...column, links: [...column.links, ...extra] };
  }
  return (
    <footer id="about" className="scroll-mt-24">
      <div className="tricolour-rule" />
      <div className="bg-ink">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-[1.5fr_repeat(3,1fr)]">
            <div>
              <Logo tone="dark" markClassName="h-11" wordmarkClassName="h-6" />

              <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/65">
                {t(content.footer.about, locale)}
              </p>

              <ul className="mt-5 flex flex-wrap gap-2">
                <li className="chip bg-white/10 text-white/80">JCI / NABH network</li>
              </ul>

              <div className="mt-5 space-y-1 text-sm font-semibold text-white/75">
                {content.contact.phone ? <p>{content.contact.phone}</p> : null}
                {content.contact.email ? <p>{content.contact.email}</p> : null}
              </div>
            </div>

            {columns.map((column) => (
              <div key={column.id}>
                <h3 className="text-base font-bold text-white">
                  {t(column.title, locale)}
                </h3>
                <ul className="mt-3 flex flex-col">
                  {column.links.map((link) => (
                    <li key={link.id}>
                      <Link
                        href={localeHref(link.href, locale)}
                        // A comfortable tap target on a phone: the row, not just the words.
                        className="inline-flex min-h-10 items-center text-sm text-white/65 transition hover:text-white"
                      >
                        {t(link.label, locale)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="mt-12 flex gap-3 rounded-xl2 bg-white/[0.06] p-5 ring-1 ring-white/10">
            <svg viewBox="0 0 24 24" className="h-5 w-5 flex-none text-saffron" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M12 4 2.5 20h19z" />
              <path d="M12 10v4M12 17h.01" />
            </svg>
            <p className="text-xs leading-relaxed text-white/60">
              {t(content.footer.disclaimer, locale)}
            </p>
          </div>

          {/* Exactly as registered, in English in every language, so it can be checked against the company records. */}
          <p translate="no" lang="en" className="mt-6 max-w-4xl text-xs leading-relaxed text-white/60">{brandOwnershipLine()}</p>
          <p translate="no" lang="en" className="mt-2 text-xs font-semibold text-white/50">{copyrightLine()}</p>
        </div>
      </div>
    </footer>
  );
}
