import Link from "next/link";
import { Hidden, href } from "./AppShell";
import { AppIcon } from "./AppIcon";
import { fmtDay } from "./view";
import { PlanWaiting } from "@/components/PlanWaiting";
import type { AppData } from "@/lib/patient-app";
import { FEELINGS, HOLD_REASONS, STEP_COUNT, dueCheckin, flowOf, hasAccepted, homeSince, type StepKey } from "@/lib/flow-rules";
import { visaPathOf } from "@/lib/journey-rules";
import { FLOW, NOW, STEPS, TURN } from "@/lib/flow-copy";
import { t } from "@/lib/localize";
import { checkinAction, holdAction, resumeAction } from "@/app/(site)/[locale]/portal/patient/flow-actions";

/** Where each step's one button leads. */
const GO: Partial<Record<StepKey, [string, string?]>> = {
  start: ["new"],
  "choose-hospital": ["options"],
  "need-info": ["options"],
  "no-hospital": ["options"],
  decide: ["options"],
  passport: ["visa"],
  visa: ["visa"],
  dates: ["trip"],
  ready: ["calendar"],
  "in-india": ["messages"],
  home: ["messages", "tab=calls"],
};

/**
 * The one thing that matters now: which of the seven steps, whose turn it is
 * and by when, and one main button. The way out (price, health, visa, "not
 * now") sits under it at every step.
 */
export function CurrentStep({ app }: { app: AppData }) {
  const { locale, step, record, today } = app;
  if (!record) return null;
  const now = NOW[step.key];
  // The passport goes on the visa checklist when we apply for the visa; else with the travel documents.
  const go = step.key === "passport" && visaPathOf(record) !== "apply" ? (["documents"] as [string, string?]) : GO[step.key];
  const costly = app.query.f === "price";
  const patient = app.portal.viewer?.role === "patient";
  const checkin = step.key === "checkin" ? dueCheckin(homeSince(record, today), today, flowOf(record).checkins) : null;
  const mayPause = patient && step.step < 6 && step.key !== "hold";
  return (
    <section className="a-card a-now" aria-labelledby="now-title">
      <div className="a-row a-between">
        <span className="a-tiny a-muted" style={{ fontWeight: 700 }}>
          {t(FLOW.step(step.step, STEP_COUNT), locale)} · {t(STEPS[step.step - 1], locale)}
        </span>
        <span className={`a-pill ${step.turn === "you" ? "t-due" : step.turn === "none" ? "t-ok" : "t-sch"}`}>{t(TURN[step.turn], locale)}</span>
      </div>
      <div className="a-seven" aria-hidden="true">
        {STEPS.map((_, index) => (
          <i key={index} className={index + 1 < step.step ? "done" : index + 1 === step.step ? "now" : ""} />
        ))}
      </div>
      <h2 id="now-title">
        {step.key === "reading" ? <PlanWaiting reference={record._id} /> : null} {t(now.title, locale)}
      </h2>
      {t(now.body, locale) ? <p>{t(now.body, locale)}</p> : null}
      {step.due ? (
        <p>
          <b>{t(FLOW.due(fmtDay(step.due.slice(0, 10), locale)), locale)}</b> {step.turn === "shifain" ? t(FLOW.sameDay, locale) : null}
        </p>
      ) : null}

      {checkin && patient ? (
        <form action={checkinAction}>
          <Hidden app={app} section="home" />
          <input type="hidden" name="key" value={checkin} />
          <p className="a-tiny a-muted" style={{ marginTop: 10 }}>
            {t(FLOW.checkin[checkin], locale)}
          </p>
          <div className="a-g3" style={{ marginTop: 8 }}>
            {FEELINGS.map((feeling) => (
              <label key={feeling} className="a-ch">
                <input type="radio" name="feeling" value={feeling} required />
                {t(FLOW.feeling[feeling], locale)}
              </label>
            ))}
          </div>
          <label className="a-field">
            <span>{t(FLOW.feelingNote, locale)}</span>
            <textarea name="note" maxLength={1000} className="a-input" />
          </label>
          <button className="a-btn a-btn-p a-w">{t(FLOW.send, locale)}</button>
          <p className="a-tiny a-muted" style={{ marginTop: 8 }}>
            {t(FLOW.urgent, locale)}
          </p>
        </form>
      ) : step.key === "hold" && patient ? (
        <form action={resumeAction}>
          <Hidden app={app} section="home" />
          <button className="a-btn a-btn-p a-w">{t(now.button!, locale)}</button>
        </form>
      ) : now.button && go ? (
        <Link href={href(app, go[0], go[1])} className="a-btn a-btn-p a-w">
          {t(now.button, locale)}
          <AppIcon name="right" />
        </Link>
      ) : null}

      <div className="a-row" style={{ gap: 18, marginTop: 14, flexWrap: "wrap" }}>
        {record.plan && record.status !== "planning" ? (
          <Link href={`/${locale}/plan/${record._id}`} className="a-link">
            {t(FLOW.viewPlan, locale)}
          </Link>
        ) : null}
        {!hasAccepted(record) ? (
          <Link href={`/${locale}/faq#visa`} className="a-link">
            {t(FLOW.canIVisa, locale)}
          </Link>
        ) : null}
      </div>
      <details style={{ marginTop: 12 }}>
        <summary className="a-sum">{t(FLOW.allSteps, locale)}</summary>
        <ol className="a-seven-list">
          {STEPS.map((name, index) => (
            <li key={index} className={index + 1 === step.step ? "now" : ""}>
              <span>{index + 1 < step.step ? "✓" : `${index + 1}.`}</span>
              {t(name, locale)}
            </li>
          ))}
        </ol>
      </details>
      {mayPause ? (
        <details id="changed" open={costly} style={{ marginTop: 10 }}>
          <summary className="a-sum">{t(FLOW.trouble, locale)}</summary>
          <form action={holdAction}>
            <Hidden app={app} section="home" />
            <p className="a-tiny a-muted" style={{ marginTop: 8 }}>
              {t(FLOW.troubleLead, locale)} {t(FLOW.urgent, locale)}
            </p>
            {HOLD_REASONS.map((reason) => (
              <label key={reason} className="a-agree" style={{ marginTop: 10 }}>
                <input type="radio" name="reason" value={reason} defaultChecked={costly && reason === "price"} required />
                {t(FLOW.hold[reason], locale)}
              </label>
            ))}
            <label className="a-field">
              <span>{t(FLOW.holdNote, locale)}</span>
              <textarea name="note" maxLength={1000} className="a-input" />
            </label>
            <button className="a-btn a-btn-s a-w" style={{ marginTop: 10 }}>
              {t(FLOW.holdSend, locale)}
            </button>
          </form>
        </details>
      ) : null}
    </section>
  );
}
