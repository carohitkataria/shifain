"use client";

import { useState } from "react";
import { Globe2, Mail, Smartphone } from "lucide-react";
import { COUNTRY_BY_NAME, OTHER_COUNTRY, countryOptions } from "@/lib/countries";
import type { Locale } from "@/lib/i18n";

type Labels = Record<"country" | "choose" | "phone" | "code" | "mobile" | "email", string>;

/** Country, which fills in the calling code; the mobile number; the email. */
export function SignUpFields({ locale, labels, email }: { locale: Locale; labels: Labels; email: string }) {
  const [country, setCountry] = useState("");
  const [dial, setDial] = useState("");

  const countries = countryOptions(locale);
  const seen = new Set<string>();
  // One entry per code, labelled with the first country that uses it ("+7" is shared).
  const codes = countries
    .map((item) => ({ dial: COUNTRY_BY_NAME.get(item.value)?.dial ?? "", label: item.label }))
    .filter((item) => item.dial && !seen.has(item.dial) && seen.add(item.dial));

  const pickCountry = (name: string) => {
    setCountry(name);
    const found = COUNTRY_BY_NAME.get(name);
    if (found) setDial(found.dial);
  };

  return (
    <>
      <label className="pl-field">
        <span className="pl-label">{labels.country}</span>
        <span className="pl-input pl-select">
          <Globe2 size={18} strokeWidth={1.75} aria-hidden="true" />
          <select translate="no" name="country" required value={country} onChange={(event) => pickCountry(event.target.value)} autoComplete="country-name">
            <option value="" disabled>
              {labels.choose}
            </option>
            {countries.map((item) => (
              <option key={item.code} value={item.value} suppressHydrationWarning>
                {item.label}
              </option>
            ))}
            <option value="Other">{OTHER_COUNTRY[locale] ?? OTHER_COUNTRY.en}</option>
          </select>
        </span>
      </label>

      <div className="pl-field">
        <label htmlFor="su-phone" className="pl-label">
          {labels.phone}
        </label>
        <div className="pl-phone">
          <span className="pl-input pl-dial">
            <select name="dial" required aria-label={labels.code} value={dial} onChange={(event) => setDial(event.target.value)} suppressHydrationWarning>
              <option value="" disabled>
                {labels.code}
              </option>
              {codes.map((item) => (
                <option key={item.dial} value={item.dial} suppressHydrationWarning>
                  +{item.dial} {item.label}
                </option>
              ))}
            </select>
          </span>
          <span className="pl-input">
            <Smartphone size={18} strokeWidth={1.75} aria-hidden="true" />
            <input id="su-phone" name="phone" type="tel" required inputMode="tel" autoComplete="tel-national" placeholder={labels.mobile} />
          </span>
        </div>
      </div>
      <label className="pl-field">
        <span className="pl-label">{labels.email}</span>
        <span className="pl-input">
          <Mail size={18} strokeWidth={1.75} aria-hidden="true" />
          <input name="email" type="email" required autoComplete="email" defaultValue={email} placeholder="you@example.com" />
        </span>
      </label>
    </>
  );
}
