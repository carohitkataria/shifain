"use client";

import { useEffect, useState } from "react";
import { COUNTRY_BY_CODE, DIAL_BY_NAME, OTHER_COUNTRY, countryOptions } from "@/lib/countries";
import { BOOKING_COPY as B } from "@/lib/directory-copy";
import { INTAKE_COPY } from "@/lib/intake-copy";
import { INTAKE as C } from "@/lib/intake-flow-copy";
import { t } from "@/lib/localize";
import { countryOf } from "@/lib/visitor-rules";
import type { L } from "@/lib/content-types";
import type { Locale } from "@/lib/i18n";
import { WhatsAppConsentBox } from "./WhatsAppConsentBox";
import { ConsentLine } from "./ConsentLine";
import { EnquiryReturned } from "./EnquiryReturned";
import { Honeypot } from "./Honeypot";
import { trackEvent } from "./SiteTracking";

const field =
  "w-full min-w-0 min-h-12 rounded-xl border border-line bg-white px-3.5 text-base text-ink placeholder:text-ink-muted transition-colors focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-tint sm:text-sm";
const label = "mb-1.5 block text-sm font-semibold text-ink";

/** The short quote request: who, where, how to reach them, and the problem, for a patient without reports. Opens a case like the hospital page's form. */
export function QuoteForm({ locale }: { locale: Locale }) {
  const [country, setCountry] = useState("");
  const [dial, setDial] = useState("");
  const [sending, setSending] = useState(false);

  const chooseCountry = (name: string) => {
    setCountry(name);
    setDial(DIAL_BY_NAME[name] ?? "");
  };

  // Their country, guessed from the device's time zone: no permission is asked and nothing is sent. They can change it.
  useEffect(() => {
    const name = COUNTRY_BY_CODE.get(countryOf(null, Intl.DateTimeFormat().resolvedOptions().timeZone))?.name;
    if (!name) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- known only in the browser, after the static page has loaded
    setCountry((current) => current || name);
    setDial((current) => current || (DIAL_BY_NAME[name] ?? ""));
  }, []);

  return (
    <form
      action="/api/enquiry"
      method="post"
      encType="multipart/form-data"
      className="space-y-4"
      onSubmit={() => {
        setSending(true);
        // A quote request is the site's main conversion. Sent only if the visitor accepted analytics.
        trackEvent("generate_lead", { route: "description" });
      }}
    >
      <h2 className="text-xl font-extrabold leading-tight tracking-[-0.01em] text-navy sm:text-[1.55rem]">
        {t(C.quote.title, locale)} <span className="mt-1 block text-base font-semibold leading-snug tracking-normal text-slate sm:text-lg">{t(C.quote.lead, locale)}</span>
      </h2>
      <input type="hidden" name="locale" value={locale} />
      <Honeypot />
      <EnquiryReturned locale={locale} />
      <div>
        <label htmlFor="quote-name" className={label}>{t(B.name, locale)}</label>
        <input id="quote-name" name="firstName" required maxLength={60} autoComplete="name" className={field} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <div className="min-w-0">
          <label htmlFor="quote-country" className={label}>{t(B.country, locale)}</label>
          <select id="quote-country" name="country" required value={country} autoComplete="country-name" translate="no" onChange={(event) => chooseCountry(event.target.value)} className={field}>
            <option value="" disabled>{t(B.countryPlaceholder, locale)}</option>
            {countryOptions(locale).map((item) => (
              <option key={item.code} value={item.value} suppressHydrationWarning>{item.label}</option>
            ))}
            <option value="Other">{t(OTHER_COUNTRY as L, locale)}</option>
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="quote-city" className={label}>{t(C.quote.city, locale)}</label>
          <input id="quote-city" name="city" maxLength={80} autoComplete="address-level2" className={field} />
        </div>
      </div>
      <div>
        <label htmlFor="quote-phone" className={label}>{t(C.quote.phone, locale)}</label>
        <div className="flex gap-2">
          <input name="dial" value={dial} onChange={(event) => setDial(event.target.value)} aria-label={t(INTAKE_COPY.dialLabel, locale)} placeholder="+" inputMode="tel" className={`${field} !w-20 flex-none !px-2 text-center`} />
          <input id="quote-phone" name="phone" type="tel" required minLength={5} autoComplete="tel-national" inputMode="tel" className={field} />
        </div>
      </div>
      <div>
        <label htmlFor="quote-problem" className={label}>{t(C.quote.problem, locale)}</label>
        <textarea id="quote-problem" name="description" rows={3} required maxLength={6000} className={`${field} py-2.5`} />
      </div>
      <ConsentLine locale={locale} id="quote-consent" name="consent" value="yes" required />
      <WhatsAppConsentBox locale={locale} id="quote-whatsapp" />
      <button type="submit" disabled={sending} aria-busy={sending} className="btn btn-primary min-h-12 w-full justify-center disabled:opacity-70">
        {t(sending ? B.sending : C.quote.submit, locale)}
      </button>
    </form>
  );
}
