import Link from "next/link";
import { redirect } from "next/navigation";
import { waitingDraft } from "@/lib/contact-gate";
import { AppShell, MoreLink, SecHead, caseNeed, href } from "@/components/patient-app/AppShell";
import { AppIcon } from "@/components/patient-app/AppIcon";
import { Greeting, OpenSheet } from "@/components/patient-app/client";
import { AskSheet, BookSheet, PickupSheet } from "@/components/patient-app/sheets";
import { PlanGrid, TodoRow } from "@/components/patient-app/rows";
import { eventTitle, fmtDay } from "@/components/patient-app/view";
import { APP } from "@/lib/patient-app-copy";
import { doctorOptions, indiaNow, loadApp, telHref, tgHref, waHref, type AppProps } from "@/lib/patient-app";
import { arrivalDate, nextEvent } from "@/lib/journey-rules";
import { t } from "@/lib/localize";
import { CurrentStep } from "@/components/patient-app/CurrentStep";
import { partOpen, type AppPart } from "@/lib/flow-rules";
import { HOME_PLAN } from "@/lib/trip-copy";

export const dynamic = "force-dynamic";

/** Home: the one step the case is on with its one button, then what is next and the parts of the app that are open. */
export default async function PatientHome(props: AppProps) {
  // A request kept as a draft until this patient signed in: open it now (api/case/activate).
  if (await waitingDraft()) redirect(`/api/case/activate?locale=${(await props.params).locale}`);
  const app = await loadApp(props);
  const { locale, record, ctx, today } = app;
  const account = app.portal.account;
  // The name exactly as the patient wrote it — no guessing at titles or which word is the "first" name.
  const first = (app.portal.viewer?.role === "family" ? app.portal.viewer.member.name : account?.firstName || (record?.patient.name !== "Website patient" ? record?.patient.name : "") || "").trim();
  const greet = { hello: t(APP.greeting.hello, locale), morning: t(APP.greeting.morning, locale), afternoon: t(APP.greeting.afternoon, locale), evening: t(APP.greeting.evening, locale), night: t(APP.greeting.night, locale) };

  if (!record) {
    return (
      <AppShell app={app} section="home">
        <Greeting name={first} labels={greet} locale={locale} />
        <div className="a-card a-pad a-sec">
          <p style={{ fontSize: 13.5 }}>{t(APP.noCase, locale)}</p>
          <Link href={href(app, "new")} className="a-btn a-btn-p a-w" style={{ marginTop: 12 }}>
            <AppIcon name="plus" />
            {t(APP.startCase, locale)}
          </Link>
        </div>
      </AppShell>
    );
  }

  const arrival = arrivalDate(record);
  const days = arrival ? Math.round((Date.parse(`${arrival}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) : null;
  const next = nextEvent(app.events, today, indiaNow());
  const nextIsCar = next && (next.source === "ride" || /pickup|transfer|airport|car/i.test(`${next.title} ${next.id}`));
  const driver = ctx?.driver;
  const patientTodo = app.todo.filter((item) => item.owner === "patient");
  const { slots } = await doctorOptions(ctx);
  const open = (part: AppPart) => partOpen(part, app.step.step);
  // Travel comes only after a hospital and its price are accepted.
  const travel = open("trip");

  return (
    <AppShell
      app={app}
      section="home"
      wide
      sheets={
        <>
          <BookSheet app={app} section="home" slots={slots} />
          <PickupSheet app={app} section="stay" />
          <AskSheet app={app} section="messages" />
        </>
      }
    >
      <Greeting name={first} labels={greet} locale={locale}>
        {days != null && travel && app.step.step < 7 ? (
          <>
            {" · "}
            <b style={{ color: "var(--primary)" }}>{days > 0 ? t(APP.daysToTravel(days), locale) : days === 0 ? t(APP.travelToday, locale) : t(APP.inIndia, locale)}</b>
          </>
        ) : null}
      </Greeting>

      <CurrentStep app={app} />

      <div className="a-cols">
        <div className="a-col">
          {travel ? <section className="a-sec">
            <SecHead icon="clock" title={t(APP.nextUp, locale)} action={<MoreLink to={href(app, "calendar")} label={t(APP.nav.calendar, locale)} />} />
            {next ? (
              <div className="a-card a-pad">
                <Link href={href(app, "calendar", `day=${next.date}&e=${next.id}`)} className="a-row a-tap">
                  <span className={`a-chip ${nextIsCar ? "c-sky" : "c-violet"}`}>
                    <AppIcon name={nextIsCar ? "car" : "calendar"} />
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ fontSize: 14 }}>{eventTitle(next, locale)}</b>
                    <div className="a-tiny a-muted">
                      {fmtDay(next.date, locale, true)}
                      {next.time ? ` · ${next.time}` : ""}
                      {nextIsCar && driver ? ` · ${driver.name.split(" ")[0]}${driver.vehicle?.plate ? ` · ${driver.vehicle.plate}` : ""}` : next.where ? ` · ${next.where}` : ""}
                    </div>
                  </div>
                </Link>
                {nextIsCar && driver ? (
                  <div className="a-actions" style={{ marginTop: 12 }}>
                    {driver.phone ? (
                      <a href={telHref(driver.phone)} className="a-btn a-btn-t">
                        <AppIcon name="phone" />
                        {t(APP.call, locale)}
                      </a>
                    ) : null}
                    {driver.telegram || driver.phone ? (
                      <a href={tgHref(driver.telegram ?? driver.phone!)} className="a-btn a-btn-tg" target="_blank" rel="noopener noreferrer">
                        <AppIcon name="tg" />
                        {t(APP.telegram, locale)}
                      </a>
                    ) : null}
                    {driver.whatsapp || driver.phone ? (
                      <a href={waHref(driver.whatsapp ?? driver.phone!)} className="a-btn a-btn-wa" target="_blank" rel="noopener noreferrer">
                        <AppIcon name="wa" />
                        {t(APP.whatsapp, locale)}
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="a-card a-pad a-tiny a-muted">{t(APP.nothingNext, locale)}</p>
            )}
          </section> : null}

          {patientTodo.length ? <section className="a-sec">
            <SecHead icon="alert" title={t(APP.todo, locale)} count={patientTodo.length} action={<MoreLink to={href(app, "tasks")} label={t(APP.all, locale)} />} />
            <ul className="a-card a-list">
              {patientTodo.slice(0, 3).map((item) => (
                <TodoRow key={item.id} item={item} app={app} />
              ))}
            </ul>
          </section> : null}

          <section className="a-sec">
            <SecHead icon="case" title={t(APP.caseSummary, locale)} action={<MoreLink to={href(app, "case")} label={t(APP.open, locale)} />} />
            <ul className="a-card a-list">
              <li>
                <Link href={href(app, "case")} className="a-li a-tap">
                  <span className="a-chip c-rose">
                    <AppIcon name="heart" />
                  </span>
                  <span className="a-t">
                    <b>{app.names.disease ?? caseNeed(app) ?? t(APP.caseShort, locale)}</b>
                    <small>{app.names.treatment ?? t(APP.fullPlan, locale)}</small>
                  </span>
                  <AppIcon name="right" />
                </Link>
              </li>
              {ctx?.doctor ? (
                <li>
                  <Link href={href(app, "case")} className="a-li a-tap">
                    <span className="a-chip c-violet">
                      <AppIcon name="stethoscope" />
                    </span>
                    <span className="a-t">
                      <b>{ctx.doctor.name}</b>
                      <small>{[ctx.doctor.designation, ctx.doctor.experienceYears ? `${ctx.doctor.experienceYears}+` : null].filter(Boolean).join(" · ")}</small>
                    </span>
                    <AppIcon name="right" />
                  </Link>
                </li>
              ) : null}
              {ctx?.hospital ? (
                <li>
                  <Link href={href(app, "case")} className="a-li a-tap">
                    <span className="a-chip c-teal">
                      <AppIcon name="hospital" />
                    </span>
                    <span className="a-t">
                      <b>{ctx.hospital.name}</b>
                      <small>{[ctx.hospital.city, ...(ctx.hospital.accreditations ?? []).slice(0, 2).map((item) => (typeof item === "string" ? item : item.name ?? item.body))].filter(Boolean).join(" · ")}</small>
                    </span>
                    <AppIcon name="right" />
                  </Link>
                </li>
              ) : null}
              {record.plan ? (
                <li>
                  <Link href={href(app, "case", "tab=plan")} className="a-li a-tap">
                    <span className="a-chip c-amber">
                      <AppIcon name="calendar" />
                    </span>
                    <span className="a-t">
                      <b>
                        {arrival ? `${fmtDay(arrival, locale)} · ` : ""}
                        {record.plan.stay.daysInCountry} {t({ en: "days", ru: "дн.", uz: "kun" }, locale)}
                      </b>
                      <small>
                        {record.plan.stay.inpatientNights} {t({ en: "nights in hospital", ru: "ноч. в клинике", uz: "kecha shifoxonada" }, locale)}
                      </small>
                    </span>
                    <AppIcon name="right" />
                  </Link>
                </li>
              ) : null}
            </ul>
          </section>

        </div>
        <div className="a-col">
          {travel ? <section className="a-sec">
            <SecHead icon="shield" title={t(APP.planStatus, locale)} action={<MoreLink to={href(app, "case")} label={t(APP.details, locale)} />} />
            <PlanGrid app={app} />
          </section> : null}

          <section className="a-sec">
            <SecHead icon="grid" title={t(APP.quick, locale)} />
            <div className="a-g3">
              {open("calendar") ? <OpenSheet id="book" className="a-tile">
                <AppIcon name="calendar" />
                {t(APP.quickTiles.book, locale)}
              </OpenSheet> : <Link href={href(app, "messages")} className="a-tile">
                <AppIcon name="chat" />
                {t(APP.quickTiles.messages, locale)}
              </Link>}
              {open("stay") ? <OpenSheet id="pickup" className="a-tile">
                <AppIcon name="car" />
                {t(APP.quickTiles.cab, locale)}
              </OpenSheet> : null}
              <Link href={href(app, "reports")} className="a-tile">
                <AppIcon name="file" />
                {t(APP.quickTiles.reports, locale)}
              </Link>
              {open("trip") ? <Link href={href(app, "trip")} className="a-tile">
                <AppIcon name="plane" />
                {t(HOME_PLAN.trip, locale)}
              </Link> : null}
              {open("stay") ? <Link href={href(app, "stay")} className="a-tile">
                <AppIcon name="bed" />
                {t(APP.quickTiles.stay, locale)}
              </Link> : null}
              {open("companions") ? <Link href={href(app, "companions")} className="a-tile">
                <AppIcon name="users" />
                {t(APP.quickTiles.companions, locale)}
              </Link> : null}
              <Link href={href(app, "family")} className="a-tile">
                <AppIcon name="family" />
                {t(APP.quickTiles.family, locale)}
                {record.family?.length ? <span className="a-bdg">{record.family.length}</span> : null}
              </Link>
              {open("payments") ? <Link href={href(app, "payments")} className="a-tile">
                <AppIcon name="wallet" />
                {t(APP.quickTiles.payments, locale)}
              </Link> : null}
              <OpenSheet id="sos" className="a-tile red">
                <AppIcon name="phone" />
                {t(APP.quickTiles.emergency, locale)}
              </OpenSheet>
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
