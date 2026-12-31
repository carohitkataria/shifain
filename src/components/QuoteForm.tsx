"use client";

import { useState } from "react";
import { DIAL_BY_NAME, OTHER_COUNTRY, countryOptions } from "@/lib/countries";
import { BOOKING_COPY as B } from "@/lib/directory-copy";
import { INTAKE_COPY } from "@/lib/intake-copy";
import { INTAKE as C } from "@/lib/intake-flow-copy";
import { t } from "@/lib/localize";
import type { L } from "@/lib/content-types";
import type { Locale } from "@/lib/i18n";
import { ConsentLine } from "./ConsentLine";
import { EnquiryReturned } from "./EnquiryReturned";
import { Honeypot } from "./Honeypot";
import { trackEvent } from "./SiteTracking";

const field =
  "w-full min-w-0 min-h-12 rounded-xl border border-line bg-white px-3.5 text-base text-ink placeholder:text-ink-muted transition-colors focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-tint sm:text-sm";
const label = "mb-1.5 block text-sm font-semibold text-ink";

/** The short quote request: who, where, how to reach them, and the problem. Opens a case like the hospital page's form. */
export function QuoteForm({ locale }: { locale: Locale }) {
  const [dial, setDial] = useState("");
  const [sending, setSending] = useState(false);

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
      <h2 className="text-xl font-extrabold leading-tight tracking-[-0.01em] text-navy sm:text-[1.55rem]">{t(C.quote.title, locale)}</h2>
      <input type="hidden" name="locale" value={locale} />
      <Honeypot />
      <EnquiryReturned locale={locale} />
      <div>
        <label htmlFor="quote-name" className={label}>{t(B.name, locale)}</label>
        <input id="quote-name" name="firstName" required maxLength={60} autoComplete="name" className={field} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <label htmlFor="quote-country" className={label}>{t(B.country, locale)}</label>
          <select id="quote-country" name="country" required defaultValue="" autoComplete="country-name" translate="no" onChange={(event) => setDial(DIAL_BY_NAME[event.target.value] ?? "")} className={field}>
            <option value="" disabled>{t(B.countryPlaceholder, locale)}</option>
            {countryOptions(locale).map((item) => (
              <option key={item.code} value={item.value} suppressHydrationWarning>{item.label}</option>
            ))}
            <option value="Other">{t(OTHER_COUNTRY as L, locale)}</option>
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="quote-phone" className={label}>{t(C.quote.phone, locale)}</label>
          <div className="flex gap-2">
            <input name="dial" value={dial} onChange={(event) => setDial(event.target.value)} aria-label={t(INTAKE_COPY.dialLabel, locale)} placeholder="+" inputMode="tel" className={`${field} !w-[4.5rem] flex-none !px-2 text-center`} />
            <input id="quote-phone" name="phone" type="tel" required minLength={5} autoComplete="tel-national" inputMode="tel" className={field} />
          </div>
        </div>
      </div>
      <div>
        <label htmlFor="quote-problem" className={label}>{t(C.quote.problem, locale)}</label>
        <textarea id="quote-problem" name="description" rows={3} required maxLength={6000} className={`${field} py-2.5`} />
      </div>
      <ConsentLine locale={locale} id="quote-consent" name="consent" value="yes" required />
      <button type="submit" disabled={sending} aria-busy={sending} className="btn btn-primary min-h-12 w-full justify-center disabled:opacity-70">
        {t(sending ? B.sending : C.quote.submit, locale)}
      </button>
    </form>
  );
}
