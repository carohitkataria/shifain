"use client";

import { useMemo, useState } from "react";
import { AppIcon } from "./AppIcon";
import { fmtDay } from "./view";
import { t } from "@/lib/localize";
import type { Locale } from "@/lib/i18n";
import { PLANNER, TRIP } from "@/lib/trip-copy";
import { CAB_CHOICES, FLIGHT_BOOKING, HOTEL_CHOICES, returnFromPlan, tripDays, tripNights, type StepKind, type StepState, type StepTab, type TripChoices, type TripProblem } from "@/lib/trip-rules";

type Tab = "plan" | StepTab | "extras";
const TABS: Tab[] = ["plan", "flights", "hospital", "stay", "car", "extras"];
const TAB_ICON: Record<Tab, string> = { plan: "calendar", flights: "plane", hospital: "hospital", stay: "bed", car: "car", extras: "plus" };

const STEP_ICON: Record<StepKind, { icon: string; kind: keyof typeof PLANNER.kind; tone: string }> = {
  "flight-in": { icon: "plane", kind: "flight", tone: "c-sky" },
  "flight-out": { icon: "plane", kind: "flight", tone: "c-sky" },
  pickup: { icon: "car", kind: "car", tone: "c-teal" },
  drop: { icon: "car", kind: "car", tone: "c-teal" },
  car: { icon: "car", kind: "car", tone: "c-teal" },
  "hotel-in": { icon: "bed", kind: "stay", tone: "c-amber" },
  "hotel-out": { icon: "bed", kind: "stay", tone: "c-amber" },
  treatment: { icon: "stethoscope", kind: "hospital", tone: "c-violet" },
};
const STATE_PILL: Record<StepState, string> = { arranged: "t-ok", own: "t-sch", open: "t-due", off: "t-off" };

type Hospital = { _id: string; name: string; city: string };

/**
 * The patient's trip as a package planner: tabs across the top (day plan,
 * flights and dates, hospital, stay, car, extras), the trip day by day, and a
 * summary with Save draft / Send beside it (under it on a phone). Every choice
 * lives in one form, so a tab that is not showing still saves.
 */
export function TripPlanner({
  locale,
  reference,
  initial,
  hospitals,
  itinerary,
  problems,
  editable,
  today,
  action,
  visa,
  stayDays = null,
}: {
  locale: Locale;
  reference: string;
  initial: TripChoices;
  hospitals: Hospital[];
  itinerary: { day: string; title: string; detail: string }[];
  problems: TripProblem[];
  editable: boolean;
  today: string;
  action: (formData: FormData) => void | Promise<void>;
  visa: { href: string } | null;
  /** The plan's days in India: the return date follows the arrival. */
  stayDays?: number | null;
}) {
  const [trip, setTrip] = useState<TripChoices>(initial);
  const [tab, setTab] = useState<Tab>(problems.length ? "flights" : "plan");
  const planned = { stay: stayDays ? { daysInCountry: stayDays } : null, itinerary };
  // The return date follows the arrival while it is the plan's own date (the patient may still change it).
  const [autoReturn, setAutoReturn] = useState(() => !initial.returnDate || initial.returnDate === returnFromPlan(initial.arrivalDate, planned));
  const planDays = (() => {
    const probe = returnFromPlan("2000-01-01", planned);
    return probe ? Math.round((Date.parse(probe) - Date.parse("2000-01-01")) / 86_400_000) + 1 : null;
  })();
  const setArrival = (value: string | null) =>
    setTrip((current) => {
      const next = { ...current, arrivalDate: value };
      const auto = returnFromPlan(value, planned);
      return autoReturn && auto ? { ...next, returnDate: auto } : next;
    });
  const set = <K extends keyof TripChoices>(key: K, value: TripChoices[K]) => setTrip((current) => ({ ...current, [key]: value }));
  const setFlight = (key: keyof TripChoices["flight"], value: string) => setTrip((current) => ({ ...current, flight: { ...current.flight, [key]: value } }));

  const days = useMemo(() => tripDays(trip, itinerary), [trip, itinerary]);
  const nights = tripNights(trip);
  const hospital = hospitals.find((item) => item._id === trip.hospitalId) ?? null;
  const go = (next: Tab) => {
    setTab(next);
    document.getElementById("trip-tabs")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  const bad = (problem: TripProblem) => (problems.includes(problem) ? "a-field-bad" : "");

  const option = <T extends string>(name: string, value: T, current: T, onPick: (value: T) => void, icon: string, title: string, sub?: string, badge?: string) => (
    <label key={value} className={`tp-opt ${current === value ? "on" : ""}`}>
      <input type="radio" name={name} value={value} checked={current === value} onChange={() => onPick(value)} disabled={!editable} />
      <span className="a-chip c-violet">
        <AppIcon name={icon} />
      </span>
      <span className="a-t">
        <b>
          {title}
          {badge ? <span className="a-pill t-ok tp-badge">{badge}</span> : null}
        </b>
        {sub ? <small>{sub}</small> : null}
      </span>
      <span className="tp-radio" aria-hidden="true" />
    </label>
  );

  const summaryRows: { icon: string; label: string; value: string; state: StepState; tab: Tab }[] = [
    { icon: "hospital", label: t(PLANNER.kind.hospital, locale), value: hospital ? `${hospital.name} · ${hospital.city}` : t(TRIP.hospitalAny, locale), state: hospital ? "arranged" : "open", tab: "hospital" },
    {
      icon: "calendar",
      label: t(TRIP.dates, locale),
      value: trip.arrivalDate ? `${fmtDay(trip.arrivalDate, locale)}${trip.returnDate ? ` – ${fmtDay(trip.returnDate, locale)}` : ""}${nights != null ? ` · ${t(PLANNER.nights(nights), locale)}` : ""}` : t(PLANNER.datesOpen, locale),
      state: trip.arrivalDate ? "arranged" : "open",
      tab: "flights",
    },
    { icon: "plane", label: t(PLANNER.kind.flight, locale), value: t(TRIP.flightBooking[trip.flightBooking], locale), state: trip.flightBooking === "shifain" ? "arranged" : trip.flightBooking === "self" ? "own" : "open", tab: "flights" },
    { icon: "car", label: t(PLANNER.kind.car, locale), value: t(TRIP.cabChoice[trip.cab], locale), state: trip.cab === "none" ? "off" : "arranged", tab: "car" },
    { icon: "bed", label: t(PLANNER.kind.stay, locale), value: t(TRIP.hotelChoice[trip.hotel], locale), state: trip.hotel === "shifain" ? "arranged" : "own", tab: "stay" },
    { icon: "translate", label: t(TRIP.interpreter, locale), value: t(trip.interpreter ? TRIP.yes : TRIP.no, locale), state: trip.interpreter ? "arranged" : "off", tab: "extras" },
  ];

  return (
    <form action={action} className="tp">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="reference" value={reference} />

      {/* The trip at a glance, like the top of a package page. */}
      <header className="a-card tp-head">
        <div className="tp-route">
          <span>{trip.flight.from || t(PLANNER.yourCity, locale)}</span>
          <AppIcon name="plane" />
          <span>{hospital?.city || t(PLANNER.toIndia, locale)}</span>
        </div>
        <div className="tp-facts">
          <span>
            <AppIcon name="calendar" />
            {trip.arrivalDate ? `${fmtDay(trip.arrivalDate, locale)}${trip.returnDate ? ` – ${fmtDay(trip.returnDate, locale)}` : ""}` : t(PLANNER.datesOpen, locale)}
          </span>
          {nights != null ? (
            <span>
              <AppIcon name="moon" />
              {t(PLANNER.nights(nights), locale)}
            </span>
          ) : null}
          <span>
            <AppIcon name="users" />
            {t(PLANNER.travellers(1 + trip.companions), locale)}
          </span>
        </div>
        <div className="tp-incl">
          {summaryRows.slice(2, 5).map((row) => (
            <span key={row.icon} className={row.state === "off" ? "off" : ""}>
              <AppIcon name={row.icon} />
              {row.label}
            </span>
          ))}
          {hospital ? (
            <span>
              <AppIcon name="hospital" />
              {t(PLANNER.kind.hospital, locale)}
            </span>
          ) : null}
        </div>
      </header>

      <nav id="trip-tabs" className="tp-tabs" role="tablist">
        {TABS.map((item) => (
          <button key={item} type="button" role="tab" aria-selected={tab === item} className={tab === item ? "on" : ""} onClick={() => setTab(item)}>
            <AppIcon name={TAB_ICON[item]} />
            {t(PLANNER.tabs[item], locale)}
          </button>
        ))}
      </nav>

      <div className="tp-grid">
        <div className="tp-main">
          {/* Day plan */}
          <section hidden={tab !== "plan"} role="tabpanel">
            {!trip.arrivalDate ? (
              <p className="a-hint">
                <AppIcon name="calendar" />
                <span>{t(PLANNER.datesHint, locale)}</span>
              </p>
            ) : null}
            <ol className="tp-days">
              {days.map((day) => (
                <li key={day.day} className="tp-day">
                  <div className="tp-day-head">
                    <b>{t(PLANNER.day(day.day), locale)}</b>
                    {day.date ? <span>{fmtDay(day.date, locale, true)}</span> : null}
                    <span className="a-pill t-sch">{t(PLANNER.role[day.role], locale)}</span>
                  </div>
                  <ul className="a-card tp-steps">
                    {day.steps.length === 0 ? <li className="tp-step tp-rest a-tiny a-muted">{t(PLANNER.restDay, locale)}</li> : null}
                    {day.steps.map((step, index) => {
                      const look = STEP_ICON[step.kind];
                      const title = step.kind === "treatment" ? step.title! : t(PLANNER.step[step.kind][step.state], locale);
                      let sub = step.kind === "treatment" ? step.detail : undefined;
                      if (step.kind === "flight-in" && step.state === "own") sub = [trip.flight.airline, trip.flight.number, trip.flight.arrivalTime ? `· ${trip.flight.arrivalTime}` : ""].filter(Boolean).join(" ");
                      if (step.kind === "flight-in" && step.state === "arranged" && trip.flight.from) sub = `${trip.flight.from} → ${hospital?.city || t(PLANNER.toIndia, locale)}`;
                      if (step.kind === "treatment" && hospital) sub = [hospital.name, sub].filter(Boolean).join(" · ");
                      if (step.kind === "hotel-in" && step.state === "arranged" && trip.hotelNote) sub = trip.hotelNote;
                      return (
                        <li key={`${step.kind}-${index}`} className={`tp-step ${step.state === "off" ? "off" : ""}`}>
                          <span className={`a-chip ${step.state === "off" ? "c-off" : look.tone}`}>
                            <AppIcon name={look.icon} />
                          </span>
                          <span className="a-t">
                            <small className="tp-kind">{t(PLANNER.kind[look.kind], locale)}</small>
                            <b>{title}</b>
                            {sub ? <small>{sub}</small> : null}
                            {step.kind !== "treatment" ? <span className={`a-pill tp-state-narrow ${STATE_PILL[step.state]}`}>{t(PLANNER.state[step.state], locale)}</span> : null}
                          </span>
                          {step.kind !== "treatment" ? <span className={`a-pill tp-state-wide ${STATE_PILL[step.state]}`}>{t(PLANNER.state[step.state], locale)}</span> : null}
                          {editable ? (
                            <button type="button" className="tp-link" onClick={() => go(step.tab)}>
                              {t(step.state === "open" ? PLANNER.choose : PLANNER.change, locale)}
                            </button>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ol>
          </section>

          {/* Flights and dates */}
          <section hidden={tab !== "flights"} role="tabpanel" className="a-card a-pad tp-panel">
            <h3>{t(TRIP.dates, locale)}</h3>
            <div className="tp-two">
              <label className={`a-field ${bad("arrival-past")}`}>
                <span>{t(trip.flightBooking === "self" ? TRIP.landingDate : TRIP.arrival, locale)}</span>
                <input className="a-input" type="date" name="arrivalDate" value={trip.arrivalDate ?? ""} min={today} onChange={(event) => setArrival(event.target.value || null)} disabled={!editable} />
              </label>
              {trip.flightBooking === "self" ? (
                <label className={`a-field ${bad("flight-details")}`}>
                  <span>{t(TRIP.arrivalTime, locale)}</span>
                  <input className="a-input" type="time" name="arrivalTime" value={trip.flight.arrivalTime} onChange={(event) => setFlight("arrivalTime", event.target.value)} disabled={!editable} />
                </label>
              ) : null}
              <label className={`a-field ${bad("return-before")}`}>
                <span>{t(TRIP.return, locale)}</span>
                <input
                  className="a-input"
                  type="date"
                  name="returnDate"
                  value={trip.returnDate ?? ""}
                  min={trip.arrivalDate ?? today}
                  onChange={(event) => {
                    setAutoReturn(false);
                    set("returnDate", event.target.value || null);
                  }}
                  disabled={!editable}
                />
                {autoReturn && planDays && trip.returnDate ? <small className="a-tiny a-muted">{t(TRIP.returnAuto(planDays), locale)}</small> : null}
              </label>
            </div>
            <h3>{t(TRIP.flights, locale)}</h3>
            <div className="tp-opts">
              {FLIGHT_BOOKING.map((value) =>
                option("flightBooking", value, trip.flightBooking, (next) => set("flightBooking", next), value === "self" ? "check" : value === "later" ? "clock" : "plane", t(TRIP.flightBooking[value], locale), undefined, value === "shifain" ? t(PLANNER.recommended, locale) : undefined),
              )}
            </div>
            {trip.flightBooking !== "later" ? (
              <div className="tp-two">
                <label className="a-field">
                  <span>{t(PLANNER.fromCity, locale)}</span>
                  <input className="a-input" name="flightFrom" value={trip.flight.from} maxLength={80} onChange={(event) => setFlight("from", event.target.value)} disabled={!editable} />
                </label>
              </div>
            ) : null}
            {trip.flightBooking === "self" ? (
              <>
                <div className="tp-two">
                  {(["in", "out"] as const).map((leg) => {
                    const kept = initial.tickets?.[leg] ?? null;
                    return (
                      <label key={leg} className="a-field">
                        <span>{t(leg === "in" ? TRIP.ticketIn : TRIP.ticketOut, locale)}</span>
                        {kept ? (
                          <small className="a-tiny">
                            <a href={`/api/patient/report/${encodeURIComponent(reference)}/${encodeURIComponent(kept)}`} target="_blank" rel="noopener noreferrer" className="a-link">
                              <AppIcon name="check" /> {t(TRIP.ticketKept, locale)}
                            </a>
                          </small>
                        ) : null}
                        <input className="a-input" type="file" name={leg === "in" ? "ticketIn" : "ticketOut"} accept="application/pdf,image/jpeg,image/png,image/webp,image/heic" disabled={!editable} />
                      </label>
                    );
                  })}
                </div>
                <p className="a-tiny a-muted">{t(TRIP.ticketHint, locale)}</p>
              </>
            ) : null}
          </section>

          {/* Hospital */}
          <section hidden={tab !== "hospital"} role="tabpanel" className="a-card a-pad tp-panel">
            <h3>{t(TRIP.hospital, locale)}</h3>
            <div className="tp-opts">
              {option("hospitalId", "", trip.hospitalId ?? "", () => set("hospitalId", null), "users", t(TRIP.hospitalAny, locale), t(PLANNER.coordinatorPick, locale), t(PLANNER.recommended, locale))}
              {hospitals.map((item) => option("hospitalId", item._id, trip.hospitalId ?? "", (next) => set("hospitalId", next || null), "hospital", item.name, item.city))}
            </div>
            {hospitals.length === 0 ? <p className="a-tiny a-muted">{t(TRIP.hospitalNone, locale)}</p> : null}
          </section>

          {/* Stay */}
          <section hidden={tab !== "stay"} role="tabpanel" className="a-card a-pad tp-panel">
            <h3>{t(TRIP.hotel, locale)}</h3>
            <div className="tp-opts">
              {HOTEL_CHOICES.map((value) =>
                option("hotel", value, trip.hotel, (next) => set("hotel", next), value === "self" ? "home" : "bed", t(TRIP.hotelChoice[value], locale), undefined, value === "shifain" ? t(PLANNER.recommended, locale) : undefined),
              )}
            </div>
            <label className="a-field">
              <span>{t(TRIP.hotelNote, locale)}</span>
              <input className="a-input" name="hotelNote" value={trip.hotelNote} maxLength={300} onChange={(event) => set("hotelNote", event.target.value)} disabled={!editable} />
            </label>
          </section>

          {/* Car */}
          <section hidden={tab !== "car"} role="tabpanel" className="a-card a-pad tp-panel">
            <h3>{t(TRIP.cab, locale)}</h3>
            <div className="tp-opts">
              {CAB_CHOICES.map((value) =>
                option("cab", value, trip.cab, (next) => set("cab", next), value === "none" ? "x" : "car", t(TRIP.cabChoice[value], locale), undefined, value === "pickup-drop" ? t(PLANNER.recommended, locale) : undefined),
              )}
            </div>
          </section>

          {/* Extras */}
          <section hidden={tab !== "extras"} role="tabpanel" className="a-card a-pad tp-panel">
            <h3>{t(TRIP.interpreter, locale)}</h3>
            <div className="tp-opts tp-opts-2">
              {option("interpreter", "yes", trip.interpreter ? "yes" : "no", () => set("interpreter", true), "translate", t(TRIP.yes, locale))}
              {option("interpreter", "no", trip.interpreter ? "yes" : "no", () => set("interpreter", false), "x", t(TRIP.no, locale))}
            </div>
            <h3>{t(TRIP.companions, locale)}</h3>
            <div className="tp-count">
              <button type="button" className="a-btn a-btn-s" onClick={() => set("companions", Math.max(0, trip.companions - 1))} disabled={!editable || trip.companions === 0} aria-label="−">
                −
              </button>
              <b>{trip.companions}</b>
              <button type="button" className="a-btn a-btn-s" onClick={() => set("companions", Math.min(2, trip.companions + 1))} disabled={!editable || trip.companions === 2} aria-label="+">
                +
              </button>
              <input type="hidden" name="companions" value={trip.companions} />
            </div>
            <label className="a-field">
              <span>{t(TRIP.note, locale)}</span>
              <textarea className="a-input" name="note" rows={3} maxLength={600} value={trip.note} onChange={(event) => set("note", event.target.value)} disabled={!editable} />
            </label>
            {visa ? (
              <a href={visa.href} className="a-li a-tap tp-visa">
                <span className="a-chip c-amber">
                  <AppIcon name="passport" />
                </span>
                <span className="a-t">
                  <b>{t(TRIP.visa, locale)}</b>
                  <small>{t(TRIP.visaOpen, locale)}</small>
                </span>
                <AppIcon name="right" />
              </a>
            ) : null}
          </section>
        </div>

        {/* The summary: beside the plan on a computer, under it on a phone. */}
        <aside className="tp-side">
          <div className="a-card a-pad">
            <h3>{t(PLANNER.summary, locale)}</h3>
            <ul className="tp-sum">
              {summaryRows.map((row) => (
                <li key={row.icon}>
                  <button type="button" onClick={() => go(row.tab)}>
                    <AppIcon name={row.icon} />
                    <span className="a-t">
                      <small>{row.label}</small>
                      <b>{row.value}</b>
                    </span>
                    <span className={`tp-dot ${STATE_PILL[row.state]}`} aria-label={t(PLANNER.state[row.state], locale)} />
                  </button>
                </li>
              ))}
              <li>
                <button type="button" onClick={() => go("extras")}>
                  <AppIcon name="users" />
                  <span className="a-t">
                    <small>{t(PLANNER.travellingWith, locale)}</small>
                    <b>
                      {t(PLANNER.you, locale)}
                      {trip.companions ? ` ${t(PLANNER.companion(trip.companions), locale)}` : ""}
                    </b>
                  </span>
                </button>
              </li>
            </ul>
            <p className="a-tiny a-muted">{t(PLANNER.summaryNote, locale)}</p>
            {editable ? (
              <div className="tp-buttons">
                <button name="intent" value="send" className="a-btn a-btn-p a-w">
                  <AppIcon name="send" />
                  {t(TRIP.send, locale)}
                </button>
                <button name="intent" value="save" className="a-btn a-btn-s a-w">
                  <AppIcon name="edit" />
                  {t(TRIP.save, locale)}
                </button>
              </div>
            ) : null}
          </div>
        </aside>
      </div>
    </form>
  );
}
