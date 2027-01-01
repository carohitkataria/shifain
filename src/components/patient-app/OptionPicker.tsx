"use client";

import { useState } from "react";
import { AppIcon } from "./AppIcon";
import type { HospitalOption } from "@/lib/case-options";
import { FLOW, OPTIONS } from "@/lib/flow-copy";
import { money } from "./view";
import { t } from "@/lib/localize";
import type { Locale } from "@/lib/i18n";

/**
 * Hospital first, then one of its doctors; either can be left to the
 * coordinator. Every price here is an estimate until a hospital has replied.
 * On a wide screen the chosen hospital's profile sits beside the list; on a
 * phone each hospital opens its basics in place. The full page opens in a new
 * tab so the choice being made here is not lost.
 */
export function OptionPicker({ locale, shown, more, initial, action, hidden }: { locale: Locale; shown: HospitalOption[]; more: HospitalOption[]; initial: { hospitalId: string; doctorId: string; alsoAsk: string[] }; action: (formData: FormData) => Promise<void>; hidden: React.ReactNode }) {
  const [hospitalId, setHospitalId] = useState(initial.hospitalId);
  const [doctorId, setDoctorId] = useState(initial.doctorId);
  const [all, setAll] = useState(more.some((item) => item.id === initial.hospitalId));
  const list = all ? [...shown, ...more] : shown;
  const chosen = list.find((item) => item.id === hospitalId) ?? null;
  const matching = chosen?.doctors.filter((doctor) => doctor.match) ?? [];
  const others = chosen?.doctors.filter((doctor) => !doctor.match) ?? [];
  const doctorLabel = (doctor: HospitalOption["doctors"][number]) =>
    [doctor.name, doctor.designation, doctor.experienceYears ? t(OPTIONS.years(doctor.experienceYears), locale) : null].filter(Boolean).join(" · ");

  return (
    <form action={action} className="a-pick">
      {hidden}
      <div className="a-pick-list">
        <fieldset className="a-opts">
          <legend>{t(OPTIONS.chooseHospital, locale)}</legend>
          {list.map((item) => (
            <div key={item.id} className={`a-opt ${item.id === hospitalId ? "on" : ""}`}>
              <label className="a-opt-main">
                <input
                  type="radio"
                  name="hospitalId"
                  value={item.id}
                  checked={item.id === hospitalId}
                  onChange={() => {
                    setHospitalId(item.id);
                    setDoctorId("");
                  }}
                />
                <span className="a-opt-t">
                  <b>
                    {item.name}
                    {item.suggested ? <span className="a-pill t-sch">{t(OPTIONS.suggested, locale)}</span> : null}
                  </b>
                  <small>{[item.city, ...item.accreditations].filter(Boolean).join(" · ")}</small>
                  {item.excels ? <small className="a-opt-x">{t(OPTIONS.excels, locale)}: {t(item.excels, locale)}</small> : null}
                  {item.stayDays ? <small>{t(OPTIONS.days(item.stayDays), locale)}</small> : null}
                </span>
                <span className="a-opt-p">
                  {item.estimate ? (
                    <>
                      <small>{t(FLOW.estimate, locale)}</small>
                      <b>
                        {money(item.estimate.min, item.estimate.currency)}
                        {item.estimate.max > item.estimate.min ? ` – ${money(item.estimate.max, item.estimate.currency)}` : ""}
                      </b>
                    </>
                  ) : (
                    <small>{t(OPTIONS.noPrice, locale)}</small>
                  )}
                </span>
              </label>
              {/* Phones: the basics open under the hospital. */}
              <details className="a-opt-more">
                <summary>
                  {t(OPTIONS.details, locale)}
                  <AppIcon name="right" />
                </summary>
                <HospitalBasics item={item} locale={locale} />
              </details>
              {hospitalId && item.id !== hospitalId ? (
                <label className="a-opt-also">
                  <input type="checkbox" name="alsoAsk" value={item.id} defaultChecked={initial.alsoAsk.includes(item.id)} />
                  {t(OPTIONS.alsoAsk, locale)}
                </label>
              ) : null}
            </div>
          ))}
          <div className={`a-opt ${hospitalId === "" ? "on" : ""}`}>
            <label className="a-opt-main">
              <input type="radio" name="hospitalId" value="" checked={hospitalId === ""} onChange={() => setHospitalId("")} />
              <span className="a-opt-t">
                <b>{t(OPTIONS.anyHospital, locale)}</b>
              </span>
            </label>
          </div>
          {!all && more.length ? (
            <button type="button" className="a-btn a-btn-t a-w" onClick={() => setAll(true)}>
              {t(OPTIONS.seeAll(more.length), locale)}
            </button>
          ) : null}
        </fieldset>

        {chosen ? (
          <label className="a-field">
            <span>{t(OPTIONS.chooseDoctor, locale)}</span>
            <select name="doctorId" className="a-input" value={doctorId} onChange={(event) => setDoctorId(event.target.value)}>
              <option value="">{t(OPTIONS.anyDoctor, locale)}</option>
              {matching.map((doctor) => (
                <option key={doctor.id} value={doctor.id}>
                  {doctorLabel(doctor)}
                </option>
              ))}
              {others.length ? (
                <optgroup label={t(OPTIONS.otherDoctors, locale)}>
                  {others.map((doctor) => (
                    <option key={doctor.id} value={doctor.id}>
                      {doctorLabel(doctor)}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </select>
            {!chosen.doctors.length ? <small className="a-tiny a-muted">{t(OPTIONS.noDoctors, locale)}</small> : null}
          </label>
        ) : null}

        <button className="a-btn a-btn-p a-w" style={{ marginTop: 14 }}>
          <AppIcon name="send" />
          {t(OPTIONS.save, locale)}
        </button>
      </div>

      {/* Wide screens: the chosen hospital beside the list. */}
      <aside className="a-pick-side a-card">
        {chosen ? <HospitalBasics item={chosen} locale={locale} side /> : <p className="a-tiny a-muted a-pad">{t(OPTIONS.pickToSee, locale)}</p>}
      </aside>
    </form>
  );
}

function HospitalBasics({ item, locale, side = false }: { item: HospitalOption; locale: Locale; side?: boolean }) {
  const { profile } = item;
  const page = `/${locale}${profile.href}`;
  const facts = [
    profile.beds ? t(OPTIONS.beds(profile.beds), locale) : null,
    profile.since ? t(OPTIONS.since(profile.since), locale) : null,
    profile.airport ? t(OPTIONS.airport(profile.airport, profile.airportKm), locale) : null,
  ].filter(Boolean);
  const about = profile.about ? t(profile.about, locale) : "";
  const doctors = item.doctors.slice(0, side ? 8 : 5);
  return (
    <div className={`a-hb ${side ? "a-hb-side" : ""}`}>
      {side && profile.cover ? (
        <a href={page} target="_blank" rel="noopener" className="a-hb-cover">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={profile.cover} alt="" loading="lazy" />
        </a>
      ) : null}
      {side ? (
        <a href={page} target="_blank" rel="noopener" className="a-hb-name">
          {item.name}
          <AppIcon name="right" />
        </a>
      ) : null}
      {side ? <p className="a-tiny a-muted">{[item.city, ...item.accreditations].filter(Boolean).join(" · ")}</p> : null}
      {facts.length ? <p className="a-hb-facts">{facts.join(" · ")}</p> : null}
      {about ? <p className="a-hb-about">{about}</p> : null}
      {doctors.length ? (
        <div className="a-hb-docs">
          <b>{t(OPTIONS.doctorsHere, locale)}</b>
          <ul>
            {doctors.map((doctor) => (
              <li key={doctor.id}>
                {doctor.name}
                {doctor.designation ? <small> · {doctor.designation}</small> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <a href={page} target="_blank" rel="noopener" className="a-btn a-btn-s a-w a-hb-open">
        {t(OPTIONS.fullProfile, locale)}
      </a>
    </div>
  );
}
