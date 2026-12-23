import Link from "next/link";
import { AppShell, href } from "@/components/patient-app/AppShell";
import { AppIcon } from "@/components/patient-app/AppIcon";
import { fmtDay } from "@/components/patient-app/view";
import { loadApp, type AppProps } from "@/lib/patient-app";
import { hospitalChoices, tripOf } from "@/lib/trip";
import { CAB_CHOICES, FLIGHT_BOOKING, HOTEL_CHOICES, type TripProblem } from "@/lib/trip-rules";
import { visaPathOf } from "@/lib/visa";
import { APP } from "@/lib/patient-app-copy";
import { TRIP } from "@/lib/trip-copy";
import { t } from "@/lib/localize";
import { tripAction } from "../../trip-actions";

export const dynamic = "force-dynamic";

/**
 * "Plan your trip": the patient picks the hospital, dates, flights, car, stay
 * and interpreter. Saved as a draft on the case; sent to the coordinator when
 * they are ready, who confirms each part. The visa has its own page, linked here.
 */
export default async function TripPage(props: AppProps) {
  const app = await loadApp(props);
  const { locale, record } = app;
  const raw = (await props.searchParams) as Record<string, string | undefined>;
  if (!record) {
    return (
      <AppShell app={app} section="trip">
        <p className="a-card a-pad">{t(APP.noCase, locale)}</p>
      </AppShell>
    );
  }
  const isPatient = app.portal.viewer?.role === "patient";
  const trip = tripOf(record as { trip?: never });
  const hospitals = await hospitalChoices(record);
  const problems = (raw.check ?? "").split(",").filter((item): item is TripProblem => item in TRIP.problem);
  const visaPath = visaPathOf(record);
  const stamp = (iso: string | null) => (iso ? fmtDay(iso, locale) : "");
  const radio = <T extends string>(name: string, options: readonly T[], current: T, label: (value: T) => string) => (
    <div style={{ display: "grid", gap: 6, marginTop: 6 }}>
      {options.map((value) => (
        <label key={value} className="a-row" style={{ gap: 8, alignItems: "center", fontSize: 13.5 }}>
          <input type="radio" name={name} value={value} defaultChecked={current === value} disabled={!isPatient} />
          {label(value)}
        </label>
      ))}
    </div>
  );

  return (
    <AppShell app={app} section="trip">
      <p className="a-tiny a-muted">{t(TRIP.lead, locale)}</p>
      {raw.ok ? (
        <p className="a-hint" role="status">
          <AppIcon name="check" />
          <span>{t(raw.ok === "sent" ? TRIP.sentOk : TRIP.savedOk, locale)}</span>
        </p>
      ) : null}
      {raw.err === "slow" ? (
        <p className="a-hint a-alert" role="alert">
          <AppIcon name="alert" />
          <span>{t(TRIP.slow, locale)}</span>
        </p>
      ) : null}
      {problems.length ? (
        <p className="a-hint a-alert" role="alert">
          <AppIcon name="alert" />
          <span>
            {raw.notsent ? `${t(TRIP.notSent, locale)} ` : ""}
            {problems.map((problem) => t(TRIP.problem[problem], locale)).join(" · ")}
          </span>
        </p>
      ) : null}
      {trip.savedAt ? (
        <p className="a-tiny a-muted">{t(trip.status === "sent" ? TRIP.sent(stamp(trip.sentAt)) : TRIP.draft(stamp(trip.savedAt)), locale)}</p>
      ) : null}

      <form action={tripAction} className="a-sec" style={{ display: "grid", gap: 12 }}>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="reference" value={record._id} />

        <section className="a-card a-pad">
          <b style={{ fontSize: 14 }}>{t(TRIP.hospital, locale)}</b>
          {hospitals.length ? (
            <select name="hospitalId" className="a-input" defaultValue={trip.hospitalId ?? ""} disabled={!isPatient} style={{ marginTop: 6 }}>
              <option value="">{t(TRIP.hospitalAny, locale)}</option>
              {hospitals.map((hospital) => (
                <option key={hospital._id} value={hospital._id}>
                  {hospital.name} · {hospital.city}
                </option>
              ))}
            </select>
          ) : (
            <small className="a-tiny a-muted" style={{ display: "block" }}>
              {t(TRIP.hospitalNone, locale)}
            </small>
          )}
        </section>

        <section className="a-card a-pad">
          <b style={{ fontSize: 14 }}>{t(TRIP.dates, locale)}</b>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "0 12px" }}>
            <label className={`a-field ${problems.includes("arrival-past") ? "a-field-bad" : ""}`}>
              <span>{t(TRIP.arrival, locale)}</span>
              <input className="a-input" type="date" name="arrivalDate" defaultValue={trip.arrivalDate ?? ""} min={app.today} disabled={!isPatient} />
            </label>
            <label className={`a-field ${problems.includes("return-before") ? "a-field-bad" : ""}`}>
              <span>{t(TRIP.return, locale)}</span>
              <input className="a-input" type="date" name="returnDate" defaultValue={trip.returnDate ?? ""} min={app.today} disabled={!isPatient} />
            </label>
          </div>
        </section>

        <section className="a-card a-pad">
          <b style={{ fontSize: 14 }}>{t(TRIP.flights, locale)}</b>
          {radio("flightBooking", FLIGHT_BOOKING, trip.flightBooking, (value) => t(TRIP.flightBooking[value], locale))}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "0 12px", marginTop: 6 }}>
            <label className="a-field">
              <span>{t(TRIP.flightFrom, locale)}</span>
              <input className="a-input" name="flightFrom" defaultValue={trip.flight.from} disabled={!isPatient} />
            </label>
            <label className="a-field">
              <span>{t(TRIP.airline, locale)}</span>
              <input className="a-input" name="airline" defaultValue={trip.flight.airline} disabled={!isPatient} />
            </label>
            <label className={`a-field ${problems.includes("flight-details") ? "a-field-bad" : ""}`}>
              <span>{t(TRIP.flightNumber, locale)}</span>
              <input className="a-input" name="flightNumber" defaultValue={trip.flight.number} disabled={!isPatient} />
            </label>
            <label className="a-field">
              <span>{t(TRIP.arrivalTime, locale)}</span>
              <input className="a-input" type="time" name="arrivalTime" defaultValue={trip.flight.arrivalTime} disabled={!isPatient} />
            </label>
          </div>
        </section>

        <section className="a-card a-pad">
          <b style={{ fontSize: 14 }}>{t(TRIP.cab, locale)}</b>
          {radio("cab", CAB_CHOICES, trip.cab, (value) => t(TRIP.cabChoice[value], locale))}
        </section>

        <section className="a-card a-pad">
          <b style={{ fontSize: 14 }}>{t(TRIP.hotel, locale)}</b>
          {radio("hotel", HOTEL_CHOICES, trip.hotel, (value) => t(TRIP.hotelChoice[value], locale))}
          <label className="a-field" style={{ marginTop: 6 }}>
            <span>{t(TRIP.hotelNote, locale)}</span>
            <input className="a-input" name="hotelNote" defaultValue={trip.hotelNote} disabled={!isPatient} />
          </label>
        </section>

        <section className="a-card a-pad" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "0 12px" }}>
          <label className="a-field">
            <span>{t(TRIP.interpreter, locale)}</span>
            <select name="interpreter" className="a-input" defaultValue={trip.interpreter ? "yes" : "no"} disabled={!isPatient}>
              <option value="yes">{t(TRIP.yes, locale)}</option>
              <option value="no">{t(TRIP.no, locale)}</option>
            </select>
          </label>
          <label className="a-field">
            <span>{t(TRIP.companions, locale)}</span>
            <select name="companions" className="a-input" defaultValue={String(trip.companions)} disabled={!isPatient}>
              {[0, 1, 2].map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </select>
          </label>
        </section>

        {visaPath !== "none" ? (
          <Link href={href(app, "visa")} className="a-card a-li a-tap">
            <span className="a-chip c-amber">
              <AppIcon name="passport" />
            </span>
            <span className="a-t">
              <b>{t(TRIP.visa, locale)}</b>
              <small>{t(TRIP.visaOpen, locale)}</small>
            </span>
            <AppIcon name="right" />
          </Link>
        ) : null}

        <section className="a-card a-pad">
          <label className="a-field">
            <span>{t(TRIP.note, locale)}</span>
            <textarea className="a-input" name="note" rows={3} defaultValue={trip.note} disabled={!isPatient} />
          </label>
        </section>

        {isPatient ? (
          <div className="a-actions">
            <button name="intent" value="save" className="a-btn a-btn-s">
              <AppIcon name="edit" />
              {t(TRIP.save, locale)}
            </button>
            <button name="intent" value="send" className="a-btn a-btn-p">
              <AppIcon name="check" />
              {t(TRIP.send, locale)}
            </button>
          </div>
        ) : null}
      </form>
    </AppShell>
  );
}
