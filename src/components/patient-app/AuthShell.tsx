import fs from "node:fs";
import path from "node:path";
import Image from "next/image";
import Link from "next/link";
import "@fontsource/dm-serif-display/400.css";
import { ClipboardCheck, Cross, HeartHandshake, Languages, UserRoundCheck } from "lucide-react";
import { Logo } from "@/components/Logo";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { getContent } from "@/lib/store";
import { LOGIN } from "@/lib/patient-login-copy";
import { t } from "@/lib/localize";
import type { Locale } from "@/lib/i18n";
import "@/app/(site)/[locale]/portal/patient/login/login.css";

// The design's display face (DM Serif Display, from our own domain). It has no Cyrillic, so Russian and Uzbek (Cyrillic) headings fall back to Georgia.

/** The welcome photo, once it is in public/patient-login; until then the story card stands on its purple wash alone. */
const PHOTO = ["welcome.webp", "welcome.jpg", "welcome.png"].find((name) => fs.existsSync(path.join(process.cwd(), "public", "patient-login", name)));

const BENEFIT_ICON = { user: UserRoundCheck, plan: ClipboardCheck, languages: Languages } as const;

/**
 * The patient sign-in and sign-up pages share one frame, from the Figma
 * design: the logo and language picker, the photo story card with the
 * journey, the form on the right (`children`), and the footer.
 */
export async function AuthShell({ locale, page, children }: { locale: Locale; page: "login" | "signup"; children: React.ReactNode }) {
  const { brand } = await getContent();
  return (
    <div className="pl">
      <header className="pl-nav">
        <Link href={`/${locale}`} className="pl-brand" aria-label="Shifain">
          {/* The strapline is part of the logo: the same words as the site header. */}
          <Logo compact tagline={t(brand.wordmarkTagline, locale)} />
        </Link>
        {/* Talking to the team is the floating help button, as on the rest of the site. */}
        <LanguageSwitcher locale={locale} path={`/portal/patient/${page}`} />
      </header>

      <div className="pl-main">
        <section className="pl-story-card" aria-label={t(LOGIN.promise, locale)}>
          <div className="pl-story">
            {PHOTO ? <Image src={`/patient-login/${PHOTO}`} alt="" fill priority sizes="(min-width: 900px) 624px, 100vw" className="pl-photo" /> : null}
            <div className={`pl-scrim ${PHOTO ? "" : "pl-scrim-solid"}`} aria-hidden="true" />
            <span className="pl-promise">
              <HeartHandshake size={16} strokeWidth={1.75} aria-hidden="true" />
              {t(LOGIN.promise, locale)}
            </span>
            <div className="pl-editorial">
              <h2 className="pl-story-title">
                {LOGIN.storyTitle.map((line) => (
                  <span key={line.en}>{t(line, locale)}</span>
                ))}
              </h2>
              <p className="pl-story-body">{t(LOGIN.storyBody, locale)}</p>
            </div>
          </div>
          <div className="pl-journey">
            <p className="pl-caps">{t(LOGIN.journey, locale)}</p>
            <ul className="pl-benefits">
              {LOGIN.benefits.map((benefit) => {
                const Icon = BENEFIT_ICON[benefit.icon as keyof typeof BENEFIT_ICON];
                return (
                  <li key={benefit.icon}>
                    <b>
                      <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                      {t(benefit.title, locale)}
                    </b>
                    <span>{t(benefit.body, locale)}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        <main className="pl-login" id="main">
          {children}
        </main>
      </div>

      <footer className="pl-footer">
        <p>
          <Cross size={12} strokeWidth={2} aria-hidden="true" className="pl-foot-mark" />
          {t(LOGIN.footer, locale)}
        </p>
        <nav aria-label="Shifain">
          <Link href={`/${locale}/faq`}>{t(LOGIN.faq, locale)}</Link>
          <Link href={`/${locale}`}>{t(LOGIN.home, locale)}</Link>
        </nav>
      </footer>
    </div>
  );
}
