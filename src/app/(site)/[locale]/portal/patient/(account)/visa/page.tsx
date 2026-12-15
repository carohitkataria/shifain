import { AppShell } from "@/components/patient-app/AppShell";
import { AppIcon } from "@/components/patient-app/AppIcon";
import { loadApp, type AppProps } from "@/lib/patient-app";
import { visaOf } from "@/lib/visa";
import { DATE_FIELDS, DETAIL_FIELDS, STEP_OWNER, detailProblems, progress, stateOf, stepsFor, whoseTurn, type VisaStep } from "@/lib/visa-rules";
import { VISA } from "@/lib/visa-copy";
import { t } from "@/lib/localize";
import { saveVisaDetailsAction, uploadVisaFileAction } from "../../visa-actions";

export const dynamic = "force-dynamic";

const UPLOADS: VisaStep[] = ["passport", "photo", "reports", "attendants"];

/**
 * The patient's medical visa: their passport details and documents on the
 * left, the checklist on the right. Each line turns green when done; the
 * header says whose turn it is (you, the hospital, or the coordinator).
 */
export default async function VisaPage(props: AppProps) {
  const app = await loadApp(props);
  const { locale, record } = app;
  const raw = (await props.searchParams) as Record<string, string | undefined>;
  if (!record) {
    return (
      <AppShell app={app} section="documents" title={t(VISA.title, locale)}>
        <p className="a-card a-pad">{t(VISA.notNeeded, locale)}</p>
      </AppShell>
    );
  }
  const visa = visaOf(record);
  const isPatient = app.portal.viewer?.role === "patient";
  if (!visa.needed) {
    return (
      <AppShell app={app} section="documents" title={t(VISA.title, locale)}>
        <p className="a-hint">
          <AppIcon name="passport" />
          <span>{t(VISA.notNeeded, locale)}</span>
        </p>
      </AppShell>
    );
  }

  const steps = stepsFor(visa);
  const turn = whoseTurn(visa);
  const { done, total } = progress(visa);
  const details = visa.details;
  const problems = raw.check ? detailProblems(details ?? {}, new Date().toISOString().slice(0, 10)) : {};
  const granted = stateOf(visa, "granted");
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="reference" value={record._id} />
    </>
  );

  const checklist = (
    <aside className="a-visa-side a-card a-pad">
      <b style={{ fontSize: 14 }}>{t(VISA.checklist, locale)}</b>
      <small className="a-tiny a-muted" style={{ display: "block" }}>
        {t(VISA.progress(done, total), locale)}
      </small>
      <div className="a-bar" aria-hidden="true">
        <span style={{ width: `${Math.round((done / total) * 100)}%` }} />
      </div>
      <ul style={{ listStyle: "none", padding: 0, margin: "10px 0 0" }}>
        {steps.map((step) => {
          const state = stateOf(visa, step);
          const now = turn?.step === step;
          return (
            <li key={step} className={`a-check ${state.status === "done" ? "done" : state.status === "rejected" ? "rejected" : ""} ${now ? "now" : ""}`}>
              <span className="a-check-dot">
                <AppIcon name={state.status === "done" ? "check" : state.status === "rejected" ? "x" : "clock"} />
              </span>
              <span style={{ flex: 1 }}>
                <b style={{ display: "block", fontSize: 13 }}>{t(VISA.steps[step], locale)}</b>
                <small className="a-muted">
                  {t(VISA.owner[STEP_OWNER[step]], locale)} · {t(VISA.status[state.status], locale)}
                </small>
                {state.status === "rejected" && state.note ? <small style={{ display: "block", color: "var(--rose)" }}>{state.note}</small> : null}
              </span>
            </li>
          );
        })}
      </ul>
    </aside>
  );

  return (
    <AppShell app={app} section="documents" title={t(VISA.title, locale)} wide>
      <p className="a-tiny a-muted">{t(VISA.lead, locale)}</p>
      <p className={`a-hint ${turn?.owner === "patient" ? "a-alert" : ""}`} role="status">
        <AppIcon name={turn ? (turn.owner === "patient" ? "alert" : "clock") : "check"} />
        <span>{t(turn ? VISA.turn[turn.owner] : VISA.turn.done, locale)}</span>
      </p>
      {raw.ok ? (
        <p className="a-hint" role="status">
          <AppIcon name="check" />
          <span>{t(raw.ok === "uploaded" ? VISA.uploaded : VISA.saved, locale)}</span>
        </p>
      ) : null}
      {raw.err ? (
        <p className="a-hint a-alert" role="alert">
          <AppIcon name="alert" />
          <span>{t(VISA.badFile, locale)}</span>
        </p>
      ) : null}
      {raw.check && Object.keys(problems).length ? (
        <p className="a-hint a-alert" role="alert">
          <AppIcon name="alert" />
          <span>{t(VISA.fixDetails, locale)}</span>
        </p>
      ) : null}

      <div className="a-visa a-sec">
        <div>
          {granted.status === "done" && granted.fileId ? (
            <a href={`/api/patient/report/${record._id}/${granted.fileId}`} target="_blank" rel="noopener noreferrer" className="a-btn a-btn-p a-w" style={{ marginBottom: 12 }}>
              <AppIcon name="download" />
              {t(VISA.download, locale)}
            </a>
          ) : null}

          <form action={saveVisaDetailsAction} className="a-card a-pad">
            {hidden}
            <b style={{ fontSize: 14, display: "block" }}>{t(VISA.steps.details, locale)}</b>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "0 12px" }}>
              {DETAIL_FIELDS.map((field) => {
                const problem = problems[field];
                return (
                  <label key={field} className={`a-field ${problem ? "a-field-bad" : ""}`}>
                    <span>
                      {t(VISA.fields[field], locale)}
                      {problem ? <small style={{ color: "var(--rose)", marginLeft: 6 }}>{t(VISA.problem[problem], locale)}</small> : null}
                    </span>
                    <input
                      className="a-input"
                      name={field}
                      type={DATE_FIELDS.includes(field) ? "date" : "text"}
                      defaultValue={details?.[field] ?? ""}
                      disabled={!isPatient}
                      autoComplete={field === "fullName" ? "name" : field === "dateOfBirth" ? "bday" : field === "homeAddress" ? "street-address" : "off"}
                    />
                  </label>
                );
              })}
            </div>
            {isPatient ? (
              <button className="a-btn a-btn-p" style={{ marginTop: 12 }}>
                {t(VISA.saveDetails, locale)}
              </button>
            ) : null}
          </form>

          {UPLOADS.filter((step) => steps.includes(step)).map((step) => {
            const state = stateOf(visa, step);
            return (
              <form key={step} action={uploadVisaFileAction} encType="multipart/form-data" className="a-card a-pad a-sec">
                {hidden}
                <input type="hidden" name="step" value={step} />
                <div className="a-row" style={{ gap: 8, alignItems: "center" }}>
                  <b style={{ fontSize: 14, flex: 1 }}>{t(VISA.steps[step], locale)}</b>
                  <span className={`a-pill ${state.status === "done" ? "t-ok" : ""}`}>{t(VISA.status[state.status], locale)}</span>
                </div>
                <small className="a-tiny a-muted">{t(VISA.hints[step as keyof typeof VISA.hints], locale)}</small>
                {state.status === "rejected" && state.note ? <small style={{ display: "block", color: "var(--rose)" }}>{state.note}</small> : null}
                {isPatient ? (
                  <span className="a-row" style={{ gap: 8, marginTop: 8 }}>
                    <input type="file" name="file" required accept={step === "photo" ? "image/jpeg,image/png" : "application/pdf,image/jpeg,image/png,image/webp"} className="a-input" style={{ flex: 1 }} />
                    <button className="a-btn a-btn-s">{t(state.status === "done" ? VISA.replace : VISA.upload, locale)}</button>
                  </span>
                ) : null}
              </form>
            );
          })}
        </div>
        {checklist}
      </div>
    </AppShell>
  );
}
