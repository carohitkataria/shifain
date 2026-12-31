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
 */
export function OptionPicker({ locale, shown, more, initial, action, hidden }: { locale: Locale; shown: HospitalOption[]; more: HospitalOption[]; initial: { hospitalId: string; doctorId: string; alsoAsk: string[] }; action: (formData: FormData) => Promise<void>; hidden: React.ReactNode }) {
  const [hospitalId, setHospitalId] = useState(initial.hospitalId);
  const [doctorId, setDoctorId] = useState(initial.doctorId);
  const [all, setAll] = useState(more.some((item) => item.id === initial.hospitalId));
  const list = all ? [...shown, ...more] : shown;
  const chosen = list.find((item) => item.id === hospitalId) ?? null;

  return (
    <form action={action}>
      {hidden}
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
      {shown.length ? <p className="a-tiny a-muted" style={{ marginTop: 10 }}>{t(OPTIONS.disclosure, locale)}</p> : null}

      {chosen ? (
        <label className="a-field">
          <span>{t(OPTIONS.chooseDoctor, locale)}</span>
          <select name="doctorId" className="a-input" value={doctorId} onChange={(event) => setDoctorId(event.target.value)}>
            <option value="">{t(OPTIONS.anyDoctor, locale)}</option>
            {chosen.doctors.map((doctor) => (
              <option key={doctor.id} value={doctor.id}>
                {[doctor.name, doctor.designation, doctor.experienceYears ? t(OPTIONS.years(doctor.experienceYears), locale) : null].filter(Boolean).join(" · ")}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <label className="a-agree">
        <input type="checkbox" name="share" value="yes" required />
        <span>
          {t(OPTIONS.consent, locale)} {hospitalId === "" ? t(OPTIONS.consentCoordinator, locale) : null}
        </span>
      </label>
      <button className="a-btn a-btn-p a-w" style={{ marginTop: 12 }}>
        <AppIcon name="send" />
        {t(OPTIONS.save, locale)}
      </button>
    </form>
  );
}
