import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, ArrowLeft, ArrowRight, KeyRound, LogIn, ShieldCheck } from "lucide-react";
import { AuthShell } from "@/components/patient-app/AuthShell";
import { SignUpFields } from "@/components/patient-app/SignUpFields";
import { PasswordInput } from "@/components/patient-app/PasswordInput";
import { currentPatient } from "@/lib/patient-auth";
import { readPendingContact } from "@/lib/pending-signin";
import { isDatabaseConfigured } from "@/lib/db";
import { APP } from "@/lib/patient-app-copy";
import { LOGIN, SIGNUP } from "@/lib/patient-login-copy";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";
import { t } from "@/lib/localize";
import { signUpAction, verifySignUpAction } from "../actions";
import { LEGAL_COMMON } from "@/lib/legal-copy";
import { MIN_PASSWORD } from "@/lib/password-hash";
import { WhatsAppConsentBox } from "@/components/WhatsAppConsentBox";

export const dynamic = "force-dynamic";

/**
 * Create an account without a case, in the same frame as the sign-in page:
 * name, country, mobile, email and a password; then a six-digit code to the
 * email and, where a phone sender is set up, one to the mobile. Most patients
 * never need it: uploading reports opens the account too, so it says that first.
 */
export default async function PatientSignUpPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ sent?: string; email?: string; dev?: string; error?: string; pc?: string; via?: string; pdev?: string }> }) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const query = await searchParams;
  if (isDatabaseConfigured() && (await currentPatient().catch(() => null))) redirect(`/${locale}/portal/patient`);
  const email = (query.email ?? (await readPendingContact()).email ?? "").slice(0, 200);
  const here = `/${locale}/portal/patient/signup`;
  const login = `/${locale}/portal/patient/login`;
  // Never in production: there the code only ever travels by email.
  const devCode = process.env.NODE_ENV !== "production" && /^\d{6}$/.test(query.dev ?? "") ? query.dev : null;
  const ERRORS: Record<string, typeof APP.errors.code> = {
    mail: APP.errors.mailSignUp,
    code: APP.errors.code,
    "phone-code": SIGNUP.errPhoneCode,
    "password-short": SIGNUP.errPasswordShort,
  };
  const error = query.error ? (ERRORS[query.error] ?? APP.errors.details) : null;
  const codeStep = Boolean(query.sent && email);
  // A code also went to the mobile: where, if we know (sms, whatsapp or telegram).
  const phoneStep = codeStep && query.pc === "1";
  const via = query.via === "sms" || query.via === "whatsapp" || query.via === "telegram" ? query.via : null;
  const phoneDev = process.env.NODE_ENV !== "production" && /^\d{6}$/.test(query.pdev ?? "") ? query.pdev : null;

  return (
    <AuthShell locale={locale} page="signup">
      <div className="pl-heading-row">
        <h1 className="pl-title">{t(codeStep ? SIGNUP.codeTitle : SIGNUP.title, locale)}</h1>
        <Link href={login} className="pl-outline">
          <LogIn size={16} strokeWidth={1.75} aria-hidden="true" />
          {t(SIGNUP.haveAccount, locale)}
        </Link>
      </div>

      {error ? (
        <p className="pl-alert" role="alert">
          <AlertCircle size={16} strokeWidth={2} aria-hidden="true" />
          {t(error, locale)}
        </p>
      ) : null}

      {codeStep ? (
        <form action={verifySignUpAction} className="pl-form">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="email" value={email} />
          <p className="pl-lead">
            {t(phoneStep ? SIGNUP.bothCodes : SIGNUP.codeLead, locale)} <b>{email}</b>
            {phoneStep ? (
              <>
                {" "}
                {t(via ? SIGNUP.phoneCodeLead[via] : SIGNUP.phoneCodeLeadAny, locale)}
              </>
            ) : null}
          </p>
          {devCode || phoneDev ? (
            <p className="pl-dev">
              {t(APP.devCode, locale)}: <b>{devCode ?? "—"}</b>
              {phoneDev ? (
                <>
                  {" · "}
                  {t(SIGNUP.phoneCode, locale)}: <b>{phoneDev}</b>
                </>
              ) : null}
            </p>
          ) : null}
          <label className="pl-field">
            <span className="pl-label">{t(phoneStep ? SIGNUP.emailCode : LOGIN.code, locale)}</span>
            <span className="pl-input">
              <KeyRound size={18} strokeWidth={1.75} aria-hidden="true" />
              <input name="code" required inputMode="numeric" autoComplete={phoneStep ? "off" : "one-time-code"} pattern="\d{6}" maxLength={6} autoFocus placeholder="••••••" className="pl-otp" />
            </span>
          </label>
          {phoneStep ? (
            <label className="pl-field">
              <span className="pl-label">{t(SIGNUP.phoneCode, locale)}</span>
              <span className="pl-input">
                <KeyRound size={18} strokeWidth={1.75} aria-hidden="true" />
                <input name="phoneCode" required inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} placeholder="••••••" className="pl-otp" />
              </span>
            </label>
          ) : null}
          <button className="pl-primary">
            {t(APP.openAccount, locale)}
            <ArrowRight size={17} strokeWidth={2} aria-hidden="true" />
          </button>
          <Link href={here} className="pl-back">
            <ArrowLeft size={15} strokeWidth={2} aria-hidden="true" />
            {t(LOGIN.back, locale)}
          </Link>
          <p className="pl-hint">{t(LOGIN.noCodeYet, locale)}</p>
        </form>
      ) : (
        <form action={signUpAction} className="pl-form">
          <p className="pl-lead">
            {t(SIGNUP.uploadFirst, locale)}{" "}
            <Link href={`/${locale}#quote-form`} className="pl-text-link">
              {t(SIGNUP.uploadLink, locale)}
            </Link>
          </p>
          <input type="hidden" name="locale" value={locale} />
          <div className="pl-two">
            <label className="pl-field">
              <span className="pl-label">{t(APP.fullName, locale)}</span>
              <span className="pl-input">
                <input name="firstName" required maxLength={80} autoComplete="given-name" placeholder={t(APP.asInPassport, locale)} />
              </span>
            </label>
            <label className="pl-field">
              <span className="pl-label">{t(APP.lastName, locale)}</span>
              <span className="pl-input">
                <input name="lastName" maxLength={80} autoComplete="family-name" />
              </span>
            </label>
          </div>

          <SignUpFields
            locale={locale}
            email={email}
            labels={{
              country: t(SIGNUP.country, locale),
              choose: t(APP.choose, locale),
              phone: t(SIGNUP.phone, locale),
              code: t(SIGNUP.code, locale),
              mobile: t(APP.mobile, locale),
              email: t(SIGNUP.email, locale),
            }}
          />

          <label className="pl-field">
            <span className="pl-label">{t(SIGNUP.password, locale)}</span>
            <PasswordInput name="password" id="pl-new-password" autoComplete="new-password" minLength={MIN_PASSWORD} show={t(LOGIN.showPassword, locale)} hide={t(LOGIN.hidePassword, locale)} placeholder={t(SIGNUP.passwordPlaceholder, locale)} />
          </label>

          <label className="pl-check pl-agree">
            <input type="checkbox" name="agree" value="yes" required />
            <span>
              {t(APP.agree, locale)}{" "}
              <a href={`/${locale}/privacy`} target="_blank" rel="noopener" className="pl-text-link">
                {t(LEGAL_COMMON.privacyLink, locale)}
              </a>
            </span>
          </label>
          <WhatsAppConsentBox locale={locale} id="su-whatsapp" />
          <button className="pl-primary">
            {t(SIGNUP.submit, locale)}
            <ArrowRight size={17} strokeWidth={2} aria-hidden="true" />
          </button>
          <p className="pl-privacy pl-center">
            <ShieldCheck size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>{t(APP.verifiedByCode, locale)}</span>
          </p>
        </form>
      )}
    </AuthShell>
  );
}
