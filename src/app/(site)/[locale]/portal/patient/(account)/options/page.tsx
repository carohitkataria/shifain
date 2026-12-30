import Link from "next/link";
import { AppShell, Hidden, href } from "@/components/patient-app/AppShell";
import { AppIcon } from "@/components/patient-app/AppIcon";
import { OptionPicker } from "@/components/patient-app/OptionPicker";
import { fmtDay, money } from "@/components/patient-app/view";
import { loadApp, type AppProps } from "@/lib/patient-app";
import { optionsFor } from "@/lib/case-options";
import { flowOf, hasAccepted, partOpen, priceLabel, type HospitalRequest } from "@/lib/flow-rules";
import { OPTIONS } from "@/lib/flow-copy";
import { APP } from "@/lib/patient-app-copy";
import { t } from "@/lib/localize";
import { acceptQuoteAction, answerHospitalAction, chooseHospitalAction } from "../../flow-actions";

export const dynamic = "force-dynamic";

/**
 * My options: choose a hospital and doctor (or leave it to the coordinator),
 * see what each hospital answered, answer its question, and accept a
 * confirmed price. Steps 3 and 4 of the seven.
 */
export default async function OptionsPage(props: AppProps) {
  const app = await loadApp(props);
  const { locale, record, step } = app;
  if (!record || !partOpen("options", step.step)) {
    return (
      <AppShell app={app} section="options">
        <p className="a-card a-pad">{t(record ? OPTIONS.notYet : APP.noCase, locale)}</p>
      </AppShell>
    );
  }
  const patient = app.portal.viewer?.role === "patient";
  const flow = flowOf(record);
  const accepted = hasAccepted(record);
  const picking = patient && !accepted;
  const options = picking ? await optionsFor(record) : { shown: [], more: [] };
  const known = new Set([...options.shown, ...options.more].map((item) => item.id));
  const first = flow.choice ? flow.choice.hospitalId ?? "" : options.shown[0]?.id ?? "";
  // The hospital's answers with a price come first: that is the decision to make.
  const requests = [...flow.requests].sort((a, b) => Number(b.reply?.kind === "quote") - Number(a.reply?.kind === "quote"));
  const picker = (
    <OptionPicker
      locale={locale}
      shown={options.shown}
      more={options.more}
      initial={{ hospitalId: known.has(first) ? first : "", doctorId: flow.choice?.doctorId ?? record.requested?.doctorId ?? "", alsoAsk: flow.choice?.alsoAsk ?? [] }}
      action={chooseHospitalAction}
      hidden={<Hidden app={app} section="options" />}
    />
  );

  return (
    <AppShell app={app} section="options" wide>
      {accepted ? (
        <p className="a-hint">
          <AppIcon name="check" />
          <span>{t(OPTIONS.done, locale)}</span>
        </p>
      ) : null}
      {requests.length ? (
        <section className="a-sec">
          <h2 className="a-h2">{t(OPTIONS.asked, locale)}</h2>
          {requests.map((request) => (
            <Request key={request.id} app={app} request={request} accepted={flow.accepted?.requestId === request.id} open={picking} />
          ))}
        </section>
      ) : null}
      {picking && !options.shown.length ? <p className="a-card a-pad a-tiny a-muted a-sec">{t(OPTIONS.none, locale)}</p> : null}
      {picking && !flow.choice ? (
        <section className="a-sec">
          <p className="a-muted" style={{ marginBottom: 12 }}>
            {t(OPTIONS.lead, locale)}
          </p>
          {picker}
        </section>
      ) : null}
      {picking && flow.choice ? (
        <details className="a-card a-pad a-sec" open={step.key === "no-hospital"}>
          <summary className="a-sum">{t(OPTIONS.change, locale)}</summary>
          <div style={{ marginTop: 12 }}>{picker}</div>
        </details>
      ) : null}
    </AppShell>
  );
}

function Request({ app, request, accepted, open }: { app: Awaited<ReturnType<typeof loadApp>>; request: HospitalRequest; accepted: boolean; open: boolean }) {
  const { locale } = app;
  const reply = request.reply;
  const state = accepted ? "accepted" : reply ? reply.kind : request.sentAt ? "sent" : "checking";
  const asks = reply?.kind === "need-info" && (!request.answer || request.answer.at < reply.at);
  return (
    <article className="a-card a-pad" style={{ marginTop: 10 }}>
      <div className="a-row a-between" style={{ alignItems: "flex-start", gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <b>{request.hospitalName}</b>
          <div className="a-tiny a-muted">{[request.city, reply?.doctorName ?? request.doctorName].filter(Boolean).join(" · ")}</div>
        </div>
        <span className={`a-pill ${state === "quote" || state === "accepted" ? "t-ok" : state === "need-info" ? "t-due" : "t-sch"}`}>{t(OPTIONS.state[state], locale)}</span>
      </div>
      {priceLabel(reply) === "confirmed" ? (
        <p className="a-price">
          {money(reply!.price!, reply!.currency)}
          {reply!.stayDays ? <small> · {t(OPTIONS.days(reply!.stayDays), locale)}</small> : null}
        </p>
      ) : null}
      {reply?.includes ? (
        <p className="a-tiny" style={{ marginTop: 6 }}>
          <b>{t(OPTIONS.includes, locale)}:</b> {reply.includes}
        </p>
      ) : null}
      {reply?.note ? (
        <p className="a-tiny" style={{ marginTop: 6 }}>
          <b>{t(OPTIONS.note, locale)}:</b> {reply.note}
        </p>
      ) : null}
      {reply ? <p className="a-tiny a-muted" style={{ marginTop: 6 }}>{fmtDay(reply.at.slice(0, 10), locale)}</p> : null}

      {open && asks ? (
        <form action={answerHospitalAction}>
          <Hidden app={app} section="options" />
          <input type="hidden" name="request" value={request.id} />
          <label className="a-field">
            <span>{t(OPTIONS.answer, locale)}</span>
            <textarea name="answer" required maxLength={2000} className="a-input" />
          </label>
          <div className="a-actions" style={{ marginTop: 10 }}>
            <button className="a-btn a-btn-p">{t(OPTIONS.sendAnswer, locale)}</button>
            <Link href={href(app, "reports")} className="a-btn a-btn-s">
              <AppIcon name="upload" />
              {t(OPTIONS.addReport, locale)}
            </Link>
          </div>
        </form>
      ) : null}
      {request.answer && !asks && reply?.kind === "need-info" ? <p className="a-tiny a-muted">{t(OPTIONS.answered, locale)}</p> : null}

      {open && reply?.kind === "quote" ? (
        <form action={acceptQuoteAction} style={{ marginTop: 12 }}>
          <Hidden app={app} section="options" />
          <input type="hidden" name="request" value={request.id} />
          <input type="hidden" name="seen" value={reply.at} />
          <button className="a-btn a-btn-p a-w">
            <AppIcon name="check" />
            {t(OPTIONS.accept, locale)}
          </button>
          <p className="a-tiny a-muted" style={{ marginTop: 8 }}>
            {t(OPTIONS.acceptNote, locale)}
          </p>
          <div className="a-actions" style={{ marginTop: 10 }}>
            <Link href={href(app, "messages", "tab=calls")} className="a-btn a-btn-t">
              <AppIcon name="video" />
              {t(OPTIONS.talk, locale)}
            </Link>
            <Link href={`${href(app, "home", "f=price")}#changed`} className="a-btn a-btn-s">
              {t(OPTIONS.notAccept, locale)}
            </Link>
          </div>
        </form>
      ) : null}
    </article>
  );
}
