"use client";

import { useState } from "react";
import { Building2, Globe2, Hash, Mail, MapPin, Smartphone } from "lucide-react";
import { AppIcon } from "./AppIcon";
import { COUNTRY_BY_NAME, OTHER_COUNTRY, countryOptions } from "@/lib/countries";
import type { Locale } from "@/lib/i18n";
import { suggestedMessenger, type ContactChannel } from "@/lib/journey-rules";

type Labels = Record<
  | "address"
  | "addressPlaceholder"
  | "city"
  | "pin"
  | "country"
  | "choose"
  | "phone"
  | "code"
  | "mobile"
  | "email"
  | "reachMe"
  | "tapToChange"
  | "suggested"
  | "telegram"
  | "whatsapp"
  | "call",
  string
>;

/**
 * The address (street, main city, PIN / postal code, country, all required),
 * the contact number with its country code on the same row, the email, and
 * how to reach them. Choosing the country fills in the code and pre-selects
 * the messenger most people there use, marked "Suggested"; they can change it.
 */
export function SignUpFields({ locale, labels, email }: { locale: Locale; labels: Labels; email: string }) {
  const [country, setCountry] = useState("");
  const [dial, setDial] = useState("");
  const [chosen, setChosen] = useState<Set<ContactChannel>>(new Set(["email"]));
  const [suggested, setSuggested] = useState<"telegram" | "whatsapp" | null>(null);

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
    const messenger = suggestedMessenger(found?.code);
    setSuggested(messenger);
    setChosen((current) => {
      const next = new Set(current);
      next.delete("telegram");
      next.delete("whatsapp");
      next.add(messenger);
      return next;
    });
  };

  const toggle = (channel: ContactChannel) =>
    setChosen((current) => {
      const next = new Set(current);
      if (next.has(channel)) next.delete(channel);
      else next.add(channel);
      return next;
    });

  const options: { key: ContactChannel; icon: string; color?: string; label: string }[] = [
    { key: "telegram", icon: "tg", color: "#229ed9", label: labels.telegram },
    { key: "whatsapp", icon: "wa", color: "#25d366", label: labels.whatsapp },
    { key: "call", icon: "phone", label: labels.call },
    { key: "email", icon: "mail", label: labels.email },
  ];
  const main = suggested && chosen.has(suggested) ? suggested : options.find((option) => chosen.has(option.key))?.key ?? "email";

  return (
    <>
      <label className="pl-field">
        <span className="pl-label">{labels.address}</span>
        <span className="pl-input">
          <MapPin size={18} strokeWidth={1.75} aria-hidden="true" />
          <input name="address" required maxLength={200} autoComplete="street-address" placeholder={labels.addressPlaceholder} />
        </span>
      </label>
      <div className="pl-two">
        <label className="pl-field">
          <span className="pl-label">{labels.city}</span>
          <span className="pl-input">
            <Building2 size={18} strokeWidth={1.75} aria-hidden="true" />
            <input name="city" required maxLength={80} autoComplete="address-level2" />
          </span>
        </label>
        <label className="pl-field">
          <span className="pl-label">{labels.pin}</span>
          <span className="pl-input">
            <Hash size={18} strokeWidth={1.75} aria-hidden="true" />
            <input name="postalCode" required maxLength={12} autoComplete="postal-code" pattern="[A-Za-z0-9][A-Za-z0-9 \-]{1,11}" />
          </span>
        </label>
      </div>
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

      <div className="pl-field">
        <span className="pl-label">
          {labels.reachMe} <small className="pl-muted">· {labels.tapToChange}</small>
        </span>
        <div className="pl-reach">
          {options.map((option) => (
            <button key={option.key} type="button" className={chosen.has(option.key) ? "on" : ""} aria-pressed={chosen.has(option.key)} onClick={() => toggle(option.key)}>
              {suggested === option.key ? <span className="pl-star">{labels.suggested}</span> : null}
              <span style={{ color: option.color }}>
                <AppIcon name={option.icon} />
              </span>
              {option.label}
            </button>
          ))}
        </div>
        {[...chosen].map((channel) => (
          <input key={channel} type="hidden" name="channels" value={channel} />
        ))}
        <input type="hidden" name="main" value={main} />
      </div>
    </>
  );
}
