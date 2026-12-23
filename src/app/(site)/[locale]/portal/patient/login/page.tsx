import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  FolderHeart,
  Hash,
  KeyRound,
  Mail,
  MessageCircle,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { AuthShell } from "@/components/patient-app/AuthShell";
import { PasswordInput } from "@/components/patient-app/PasswordInput";
import { LoginIdentifier } from "@/components/patient-app/LoginIdentifier";
import { TelegramTile } from "@/components/patient-app/TelegramSignIn";
import { currentPatient } from "@/lib/patient-auth";
import { readPendingContact } from "@/lib/pending-signin";
import { canSendPhoneCodes, phoneCodeSenders } from "@/lib/phone-codes";
import { isDatabaseConfigured } from "@/lib/db";
import { botUsername } from "@/lib/telegram-login";
import { APP } from "@/lib/patient-app-copy";
import { LOGIN } from "@/lib/patient-login-copy";
import { t } from "@/lib/localize";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";
import type { L } from "@/lib/content-types";
import {
  passwordLoginAction,
  patientLoginAction,
  requestEmailCodeAction,
  requestPhoneCodeAction,
  verifyEmailCodeAction,
  verifyPhoneCodeAction,
} from "../actions";

export const dynamic = "force-dynamic";

type Query = { verify?: string; with?: string; otp?: string; sent?: string; email?: string; phone?: string; id?: string; ref?: string; dev?: string; error?: string; then?: string; forgot?: string; via?: string };

/** What the right-hand column shows. */
type View = "password" | "otp-email" | "code-email" | "otp-whatsapp" | "code-whatsapp" | "forgot" | "reference" | "code-reference";

function viewOf(query: Query, pending: { email: string; phone: string }): View {
  if (query.otp === "whatsapp") return query.sent && pending.phone ? "code-whatsapp" : "otp-whatsapp";
  if (query.sent && pending.email) return "code-email";
  if (query.otp === "email") return "otp-email";
  if (query.forgot) return "forgot";
  if (query.with === "reference") return query.sent ? "code-reference" : "reference";
  return "password";
}

const ERRORS: Record<string, L> = {
  password: LOGIN.errPassword,
  slow: LOGIN.errSlow,
  phone: LOGIN.errPhone,
  whatsapp: LOGIN.errWhatsApp,
  code: APP.errors.code,
  mail: APP.errors.mail,
  email: APP.errors.email,
  telegram: APP.errors.telegram,
  plan: LOGIN.errPlan,
  fresh: LOGIN.errFresh,
  nochannel: LOGIN.errNoChannel,
  "1": APP.errors.reference,
};

/**
 * Sign in, as in the Figma design: email or mobile number with a password;
 * or a one-time code by WhatsApp, Telegram or email; or the case reference and
 * mobile number given at the start. "Forgot password?" signs in by a code and
 * ends on Settings to choose a new password.
 */
export default async function PatientLoginPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Query> }) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const query = await searchParams;
  // A signed-in patient is sent on — unless they are here to verify again for a sensitive action.
  if (query.error !== "fresh" && isDatabaseConfigured() && (await currentPatient().catch(() => null))) redirect(`/${locale}/portal/patient`);

  const here = `/${locale}/portal/patient/login`;
  // The address a code went to waits in a cookie (pending-signin.ts); ?email= / ?phone= still work for old links.
  const pending = await readPendingContact();
  const email = (query.email ?? pending.email ?? "").slice(0, 200);
  const phone = (query.phone ?? pending.phone ?? "").slice(0, 30);
  const view = viewOf(query, { email, phone });
  const reset = query.then === "password" || view === "forgot";
  const thenField = reset ? <input type="hidden" name="then" value="password" /> : null;
  const thenQuery = reset ? "&then=password" : "";
  const id = (query.id ?? "").slice(0, 200);
  const ref = (query.ref ?? "").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 40);
  const whatsapp = canSendPhoneCodes();
  // With SMS or the Telegram Gateway set up, a phone code goes the way the number's country prefers: the words say so.
  const senders = phoneCodeSenders();
  const phoneMulti = senders.telegram || senders.sms;
  const sentVia = query.via === "telegram" || query.via === "whatsapp" || query.via === "sms" ? query.via : null;
  const telegram = isDatabaseConfigured() && Boolean(await botUsername().catch(() => null));
  // Never in production: there a code only ever travels by email or WhatsApp.
  const devCode = process.env.NODE_ENV !== "production" && /^\d{6}$/.test(query.dev ?? "") ? query.dev : null;
  const error = query.error === "whatsapp" && phoneMulti ? LOGIN.errPhoneSend : query.error ? ERRORS[query.error] ?? APP.errors.reference : null;

  const heading: Record<View, [L, React.ReactNode]> = {
    password: [LOGIN.title, null],
    "otp-email": [reset ? LOGIN.forgotTitle : LOGIN.otpEmailTitle, t(LOGIN.otpEmailLead, locale)],
    "code-email": [
      LOGIN.codeTitle,
      <>
        {t(LOGIN.codeLead, locale)} <b>{email}</b>
      </>,
    ],
    "otp-whatsapp": [
      reset ? LOGIN.forgotTitle : phoneMulti ? LOGIN.otpPhoneTitle : LOGIN.otpWhatsTitle,
      t(!phoneMulti ? LOGIN.otpWhatsLead : LOGIN.otpPhoneLead, locale),
    ],
    "code-whatsapp": [
      sentVia === "telegram" ? LOGIN.codeTitleTelegram : sentVia === "sms" ? LOGIN.codeTitleSms : sentVia === "whatsapp" || !phoneMulti ? LOGIN.codeTitleWhats : LOGIN.codeTitlePhone,
      <>
        {t(sentVia === "telegram" ? LOGIN.codeLeadTelegram : sentVia === "sms" ? LOGIN.codeLeadSms : sentVia === "whatsapp" || !phoneMulti ? LOGIN.codeLeadWhats : LOGIN.codeLeadPhone, locale)} <b>{phone}</b>
      </>,
    ],
    forgot: [LOGIN.forgotTitle, t(LOGIN.forgotLead, locale)],
    reference: [LOGIN.refTitle, t(LOGIN.refLead, locale)],
    "code-reference": [LOGIN.caseCodeTitle, t(LOGIN.caseCodeLead, locale)],
  };
  const [title, lead] = heading[view];

  const back = (
    <Link href={here} className="pl-back">
      <ArrowLeft size={15} strokeWidth={2} aria-hidden="true" />
      {t(LOGIN.back, locale)}
    </Link>
  );

  /**
   * The ways in without a password: a one-time code by WhatsApp, Telegram or
   * email, or the case number. On "Forgot password?" each code ends on
   * Settings, and the case number is left out.
   */
  const tileCount = Number(whatsapp) + Number(telegram) + 1 + Number(!reset);
  const codeTiles = (
    <div className={`pl-tiles ${tileCount === 4 ? "pl-tiles-4" : ""}`}>
      {whatsapp ? (
        <Link href={`${here}?otp=whatsapp${thenQuery}`} className="pl-tile">
          <MessageCircle size={19} strokeWidth={1.75} aria-hidden="true" />
          {phoneMulti ? t(LOGIN.phoneTile, locale) : "WhatsApp"}
        </Link>
      ) : null}
      {telegram ? <TelegramTile locale={locale} reset={reset} className="pl-tile" statusClassName="pl-tile-status" /> : null}
      <Link href={`${here}?otp=email${thenQuery}`} className="pl-tile">
        <Mail size={19} strokeWidth={1.75} aria-hidden="true" />
        {t(LOGIN.byEmail, locale)}
      </Link>
      {reset ? null : (
        <Link href={`${here}?with=reference`} className="pl-tile">
          <FolderHeart size={19} strokeWidth={1.75} aria-hidden="true" />
          {t(LOGIN.caseTile, locale)}
        </Link>
      )}
    </div>
  );

  const codeForm = (action: (formData: FormData) => Promise<void>, hidden: React.ReactNode, again: string) => (
    <form action={action} className="pl-form">
      <input type="hidden" name="locale" value={locale} />
      {hidden}
      {thenField}
      {devCode ? (
        <p className="pl-dev">
          {t(APP.devCode, locale)}: <b>{devCode}</b>
        </p>
      ) : null}
      <label className="pl-field">
        <span className="pl-label">{t(LOGIN.code, locale)}</span>
        <span className="pl-input">
          <KeyRound size={18} strokeWidth={1.75} aria-hidden="true" />
          <input name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} autoFocus placeholder="••••••" className="pl-otp" />
        </span>
      </label>
      <button className="pl-primary">
        {t(LOGIN.verify, locale)}
        <ArrowRight size={17} strokeWidth={2} aria-hidden="true" />
      </button>
      <div className="pl-row-links">
        {back}
        <Link href={again} className="pl-text-link">
          {t(LOGIN.sendAgain, locale)}
        </Link>
      </div>
      <p className="pl-hint">{t(LOGIN.noCodeYet, locale)}</p>
    </form>
  );

  return (
    <AuthShell locale={locale} page="login">
      <div className="pl-welcome">
        <p className="pl-eyebrow">{t(LOGIN.eyebrow, locale)}</p>
        <h1 className="pl-title">{t(title, locale)}</h1>
        {lead ? <p className="pl-lead">{lead}</p> : null}
      </div>

      {query.verify === "case" && !error ? (
        <p className="pl-dev" role="status">
          {t(LOGIN.heldRequest, locale)}
        </p>
      ) : null}

      {error ? (
        <p className="pl-alert" role="alert">
          <AlertCircle size={16} strokeWidth={2} aria-hidden="true" />
          {t(error, locale)}
        </p>
      ) : null}

      {view === "password" ? (
        <>
          <form action={passwordLoginAction} className="pl-form">
            <input type="hidden" name="locale" value={locale} />
            <LoginIdentifier
              locale={locale}
              initial={id}
              labels={{
                email: t(LOGIN.byEmail, locale),
                mobile: t(LOGIN.byMobile, locale),
                emailLabel: t(LOGIN.email, locale),
                mobileLabel: t(LOGIN.byMobile, locale),
                code: t(LOGIN.countryCode, locale),
                number: t(LOGIN.mobileNumber, locale),
              }}
            />
            <div className="pl-field">
              <div className="pl-label-row">
                <label htmlFor="pl-password" className="pl-label">
                  {t(LOGIN.password, locale)}
                </label>
                <Link href={`${here}?forgot=1`} className="pl-forgot">
                  {t(LOGIN.forgot, locale)}
                </Link>
              </div>
              <PasswordInput show={t(LOGIN.showPassword, locale)} hide={t(LOGIN.hidePassword, locale)} placeholder={t(LOGIN.passwordPlaceholder, locale)} />
            </div>
            <label className="pl-check">
              <input type="checkbox" name="remember" value="yes" />
              <span>{t(LOGIN.remember, locale)}</span>
            </label>
            <button className="pl-primary">
              {t(LOGIN.login, locale)}
              <ArrowRight size={17} strokeWidth={2} aria-hidden="true" />
            </button>
          </form>

          <div className="pl-alt">
            <div className="pl-divider">
              <span />
              <small>{t(LOGIN.otpDivider, locale)}</small>
              <span />
            </div>
            {codeTiles}
          </div>
        </>
      ) : null}

      {view === "forgot" ? (
        <div className="pl-alt">
          {codeTiles}
          <p className="pl-note">{t(LOGIN.otpNote, locale)}</p>
          {back}
        </div>
      ) : null}

      {view === "otp-email" ? (
        <form action={requestEmailCodeAction} className="pl-form">
          <input type="hidden" name="locale" value={locale} />
          {thenField}
          <label className="pl-field">
            <span className="pl-label">{t(LOGIN.email, locale)}</span>
            <span className="pl-input">
              <Mail size={18} strokeWidth={1.75} aria-hidden="true" />
              <input name="email" type="email" required autoComplete="email" autoFocus defaultValue={email} placeholder="you@example.com" />
            </span>
          </label>
          <button className="pl-primary">
            {t(LOGIN.sendCode, locale)}
            <ArrowRight size={17} strokeWidth={2} aria-hidden="true" />
          </button>
          {back}
        </form>
      ) : null}

      {view === "code-email"
        ? codeForm(
            verifyEmailCodeAction,
            <>
              <input type="hidden" name="email" value={email} />
              <input type="hidden" name="from" value="login" />
            </>,
            `${here}?otp=email${thenQuery}`,
          )
        : null}

      {view === "otp-whatsapp" ? (
        <form action={requestPhoneCodeAction} className="pl-form">
          <input type="hidden" name="locale" value={locale} />
          {thenField}
          <label className="pl-field">
            <span className="pl-label">{t(LOGIN.byMobile, locale)}</span>
            <span className="pl-input">
              <Smartphone size={18} strokeWidth={1.75} aria-hidden="true" />
              <input name="phone" type="tel" inputMode="tel" required autoComplete="tel" autoFocus defaultValue={phone} placeholder={t(LOGIN.mobilePlaceholder, locale)} />
            </span>
          </label>
          <button className="pl-primary">
            {t(phoneMulti ? LOGIN.sendPhone : LOGIN.sendWhats, locale)}
            <ArrowRight size={17} strokeWidth={2} aria-hidden="true" />
          </button>
          {back}
        </form>
      ) : null}

      {view === "code-whatsapp" ? codeForm(verifyPhoneCodeAction, <input type="hidden" name="phone" value={phone} />, `${here}?otp=whatsapp${thenQuery}`) : null}

      {view === "code-reference" ? codeForm(patientLoginAction, <input type="hidden" name="reference" value={ref} />, `${here}?with=reference&ref=${encodeURIComponent(ref)}`) : null}

      {view === "reference" ? (
        <form action={patientLoginAction} className="pl-form">
          <input type="hidden" name="locale" value={locale} />
          <label className="pl-field">
            <span className="pl-label">{t(LOGIN.reference, locale)}</span>
            <span className="pl-input">
              <Hash size={18} strokeWidth={1.75} aria-hidden="true" />
              <input name="reference" required autoComplete="off" autoCapitalize="characters" defaultValue={ref} autoFocus={!ref} placeholder={t(LOGIN.referencePlaceholder, locale)} className="pl-upper" />
            </span>
          </label>
          <label className="pl-field">
            <span className="pl-label">{t(LOGIN.mobile, locale)}</span>
            <span className="pl-input">
              <Smartphone size={18} strokeWidth={1.75} aria-hidden="true" />
              <input name="phone" required type="tel" inputMode="tel" autoComplete="tel" autoFocus={Boolean(ref)} placeholder={t(LOGIN.mobilePlaceholder, locale)} />
            </span>
          </label>
          <button className="pl-primary">
            {t(LOGIN.verify, locale)}
            <ArrowRight size={17} strokeWidth={2} aria-hidden="true" />
          </button>
          {back}
        </form>
      ) : null}

      <div className="pl-account">
        <p>
          {t(LOGIN.newHere, locale)}{" "}
          <Link href={`/${locale}/portal/patient/signup`} className="pl-text-link">
            {t(LOGIN.signUp, locale)}
          </Link>
        </p>
        <p className="pl-privacy">
          <ShieldCheck size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>{t(LOGIN.privacy, locale)}</span>
        </p>
      </div>
    </AuthShell>
  );
}
