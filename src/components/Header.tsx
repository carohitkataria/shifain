import Link from "next/link";
import { Logo } from "./Logo";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { MobileMenu } from "./MobileMenu";
import { AccountLabel } from "./AccountLabel";
import { t } from "@/lib/localize";
import type { L, SiteContent } from "@/lib/content-types";
import { isTranslatedLocale, type Locale } from "@/lib/i18n";

const UserIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="8" r="4" />
    <path d="M4.5 20.5c1.2-3.8 4.2-5.8 7.5-5.8s6.3 2 7.5 5.8" />
  </svg>
);

const SIGN_IN: L = { en: "Sign in", ru: "Войти", uz: "Kirish" };
const MY_ACCOUNT: L = { en: "My account", ru: "Мой кабинет", uz: "Kabinetim" };
const FAQ_NAV: L = { en: "FAQ", ru: "Вопросы", uz: "Savollar" };

export function Header({
  content,
  locale,
  path = "",
  account,
}: {
  content: SiteContent;
  locale: Locale;
  path?: string;
  /** Set on pages a signed-in patient sees: the button then leads to their space, not to sign-in. */
  account?: string;
}) {
  const home = `/${locale}`;
  const nav = [
    { href: `${home}/treatments`, label: t(content.nav.treatments, locale) },
    { href: `${home}/hospitals`, label: t(content.nav.hospitals, locale) },
    { href: `${home}#journey`, label: t(content.nav.ourProcess, locale) },
    { href: `${home}#why-india`, label: t(content.nav.whyIndia, locale), wide: true },
    { href: `${home}#costs`, label: t(content.nav.costEstimate, locale) },
    { href: `/${locale}/about`, label: t(content.nav.aboutUs, locale) },
    { href: `${home}/faq`, label: t(FAQ_NAV, locale) },
  ];
  const login = { href: `${home}/portal/patient`, label: account ?? t(SIGN_IN, locale) };
  // Translated menus run longer than the English: the full menu waits for a wider screen.
  const roomy = isTranslatedLocale(locale);

  return (
    <header className="sticky top-0 z-40 bg-hero/95 backdrop-blur">
      <div className="mx-auto flex max-w-[100rem] items-center gap-2 px-4 py-3 sm:gap-3 sm:px-6 lg:px-12 lg:py-4">
        <Link href={home} className="shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand">
          <Logo
            tagline={t(content.brand.wordmarkTagline, locale)}
            markClassName="h-9 sm:h-14"
            wordmarkClassName="h-6 sm:h-9"
          />
        </Link>

        <nav
          aria-label="Primary"
          className={`hidden flex-1 items-center justify-center gap-1 2xl:flex 2xl:gap-3 ${roomy ? "" : "xl:flex"}`}
        >
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="whitespace-nowrap rounded-full px-3 py-2.5 text-[15px] font-medium text-navy transition-colors hover:bg-white/70 hover:text-violet focus-visible:outline-2 focus-visible:outline-brand"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className={`ms-auto flex shrink-0 items-center gap-1 sm:gap-2 2xl:ms-0 ${roomy ? "" : "xl:ms-0"}`}>
          <LanguageSwitcher locale={locale} path={path} />

          <Link
            href={login.href}
            className="inline-flex min-h-11 max-w-[9.5rem] items-center gap-2 rounded-full border-[1.5px] border-violet/70 bg-white/40 px-3 text-sm font-semibold text-violet transition hover:bg-violet hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-12 sm:max-w-none sm:px-6 sm:text-[15px]"
          >
            <UserIcon className="hidden h-5 w-5 flex-none sm:block" />
            {account ? <span className="truncate">{login.label}</span> : <AccountLabel signIn={t(SIGN_IN, locale)} account={t(MY_ACCOUNT, locale)} />}
          </Link>

          <MobileMenu items={nav} wide={roomy} />
        </div>
      </div>
    </header>
  );
}
