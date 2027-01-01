import { AppShell } from "@/components/patient-app/AppShell";
import { AppIcon } from "@/components/patient-app/AppIcon";
import { VisaUploadForm } from "@/components/patient-app/VisaUploadForm";
import { loadApp, type AppProps } from "@/lib/patient-app";
import { visaOf, visaPathOf } from "@/lib/visa";
import { DATE_FIELDS, DETAIL_FIELDS, DETAIL_GROUPS, MARITAL_STATUSES, PATIENT_UPLOAD_STEPS, STEP_OWNER, VISA_FREE, detailProblems, patientPartDone, progress, routesFor, stateOf, stepsFor, whoseTurn, type VisaDetails, type VisaRoute, type VisaStep } from "@/lib/visa-rules";
import { documentList } from "@/lib/journey-rules";
import { samePerson } from "@/lib/case-reader-rules";
import { VISA } from "@/lib/visa-copy";
import { t } from "@/lib/localize";
import { ownVisaAction, passportNameAction, saveVisaDetailsAction, uploadVisaFileAction, visaRouteAction } from "../../visa-actions";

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
  const path = visaPathOf(record);
  const country = record.patient.country;
  const hiddenFields = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="reference" value={record._id} />
    </>
  );
  const notice = raw.ok ? (
    <p className="a-hint" role="status">
      <AppIcon name="check" />
      <span>{t(raw.ok === "read" ? VISA.passportRead : raw.ok === "uploaded" ? VISA.uploaded : raw.ok === "exempt" ? VISA.exemptDone : VISA.saved, locale)}</span>
    </p>
  ) : raw.err ? (
    <p className="a-hint a-alert" role="alert">
      <AppIcon name="alert" />
      <span>{t(VISA.badFile, locale)}</span>
    </p>
  ) : null;
  const visaFreeNote = (
    <p className="a-tiny a-muted a-sec">
      <b>{t(VISA.visaFreeTitle, locale)}.</b> {t(VISA.visaFreeList, locale)}
    </p>
  );
  // One button per way to get the visa; the first is the recommended one.
  const routeButton = (route: VisaRoute, primary: boolean) => (
    <form key={route} action={visaRouteAction} className="a-card a-pad">
      {hiddenFields}
      <input type="hidden" name="route" value={route} />
      <div className="a-row" style={{ gap: 8, alignItems: "center" }}>
        <b style={{ fontSize: 14, flex: 1 }}>{t(VISA.route[route], locale)}</b>
        {primary ? <span className="a-pill t-ok">{t(VISA.recommended, locale)}</span> : null}
      </div>
      <small className="a-tiny a-muted" style={{ display: "block", marginTop: 4 }}>
        {t(VISA.routeNote[route], locale)}
      </small>
      {isPatient ? (
        <button className={`a-btn ${primary ? "a-btn-p" : "a-btn-s"}`} style={{ marginTop: 10 }}>
          {t(VISA.route[route], locale)}
        </button>
      ) : null}
    </form>
  );
  const switchLink = (route: VisaRoute) =>
    isPatient ? (
      <form action={visaRouteAction} style={{ marginTop: 12 }}>
        {hiddenFields}
        <input type="hidden" name="route" value={route} />
        <button className="a-btn a-btn-t">{t(route === "own" ? VISA.switchOwn : VISA.switchApply, locale)}</button>
      </form>
    ) : null;

  // Travelling within India: no visa, nothing to upload.
  if (path === "none") {
    return (
      <AppShell app={app} section="documents" title={t(VISA.title, locale)}>
        <p className="a-hint">
          <AppIcon name="check" />
          <span>{t(VISA.domestic, locale)}</span>
        </p>
      </AppShell>
    );
  }

  // A visa-free country: confirm none is needed, or say how to get one. Any other country: choose.
  if (path === "confirm" || path === "choose") {
    const routes = routesFor(country);
    const free = VISA_FREE[Object.keys(VISA_FREE).find((name) => name.toLowerCase() === country.trim().toLowerCase()) ?? ""];
    return (
      <AppShell app={app} section="documents" title={t(VISA.title, locale)}>
        {notice}
        <p className="a-hint a-alert" role="status">
          <AppIcon name="passport" />
          <span>
            <b style={{ display: "block" }}>{t(path === "confirm" ? VISA.confirmTitle : VISA.chooseTitle, locale)}</b>
            {path === "confirm" && free ? t(VISA.confirmBody(country, free.stay), locale) : null}
          </span>
        </p>
        <div className="a-sec" style={{ display: "grid", gap: 12 }}>
          {routes.map((route, index) => routeButton(route, index === 0))}
        </div>
        {visaFreeNote}
      </AppShell>
    );
  }

  if (path === "exempt") {
    return (
      <AppShell app={app} section="documents" title={t(VISA.title, locale)}>
        <p className="a-hint" role="status">
          <AppIcon name="check" />
          <span>{t(VISA.exemptDone, locale)}</span>
        </p>
        <p className="a-tiny a-muted a-sec">{t(VISA.changeMind, locale)}</p>
        {switchLink("apply")}
        {switchLink("own")}
        {visaFreeNote}
      </AppShell>
    );
  }

  // Their own visa: upload it with its number and expiry; the desk checks it.
  if (path === "own") {
    const doc = documentList(record).find((item) => item.key === "visa");
    const own = visa.own;
    const problems = (raw.own ?? "").split(",").filter(Boolean) as (keyof typeof VISA.ownProblem)[];
    return (
      <AppShell app={app} section="documents" title={t(VISA.title, locale)}>
        {notice}
        {problems.length ? (
          <p className="a-hint a-alert" role="alert">
            <AppIcon name="alert" />
            <span>{problems.map((problem) => t(VISA.ownProblem[problem], locale)).join(" · ")}</span>
          </p>
        ) : null}
        {doc && (doc.status === "uploaded" || doc.status === "verified" || doc.status === "issued") ? (
          <p className="a-hint" role="status">
            <AppIcon name={doc.status === "uploaded" ? "clock" : "check"} />
            <span>
              {t(doc.status === "uploaded" ? VISA.ownStatus.uploaded : VISA.ownStatus.verified, locale)}
              {own ? ` · ${own.number} · ${own.validUntil}` : ""}
            </span>
          </p>
        ) : null}
        <form action={ownVisaAction} encType="multipart/form-data" className="a-card a-pad a-sec">
          {hiddenFields}
          <b style={{ fontSize: 14, display: "block" }}>{t(VISA.ownTitle, locale)}</b>
          <small className="a-tiny a-muted">{t(VISA.routeNote.own, locale)}</small>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: "0 12px", marginTop: 8 }}>
            <label className="a-field">
              <span>{t(VISA.ownNumber, locale)}</span>
              <input className="a-input" name="number" required defaultValue={own?.number ?? ""} disabled={!isPatient} />
            </label>
            <label className="a-field">
              <span>{t(VISA.ownValid, locale)}</span>
              <input className="a-input" name="validUntil" type="date" required defaultValue={own?.validUntil ?? ""} disabled={!isPatient} />
            </label>
          </div>
          {isPatient ? (
            <label className="a-field">
              <span>{t(VISA.ownFile, locale)}</span>
              <span className="a-row" style={{ gap: 8 }}>
                <input type="file" name="file" required accept="application/pdf,image/jpeg,image/png,image/webp" className="a-input" style={{ flex: 1 }} />
                <button className="a-btn a-btn-p">{t(own?.fileId ? VISA.replace : VISA.upload, locale)}</button>
              </span>
            </label>
          ) : null}
        </form>
        {switchLink("apply")}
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

  const upload = (step: VisaStep) => {
    const state = stateOf(visa, step);
    const done = state.status === "done";
    return (
      <details key={step} className={`a-vsec a-sec ${done ? "done" : ""}`} open={!done}>
        <summary>
          <span className="a-vsec-dot">
            <AppIcon name={done ? "check" : state.status === "rejected" ? "x" : "upload"} />
          </span>
          <b>{t(VISA.steps[step], locale)}</b>
          <span className={`a-pill ${done ? "t-ok" : state.status === "rejected" ? "t-due" : ""}`}>{t(done ? VISA.uploadedFile : VISA.status[state.status], locale)}</span>
        </summary>
        <VisaUploadForm action={uploadVisaFileAction} className="a-vsec-body">
          {hidden}
          <input type="hidden" name="step" value={step} />
          <small className="a-tiny a-muted">{t(VISA.hints[step as keyof typeof VISA.hints], locale)}</small>
          {state.status === "rejected" && state.note ? <small style={{ display: "block", color: "var(--rose)" }}>{state.note}</small> : null}
          {isPatient ? (
            <>
              {done ? <small className="a-tiny" style={{ display: "block", marginTop: 8, fontWeight: 700 }}>{t(VISA.replaceFile, locale)}</small> : null}
              <span className="a-row" style={{ gap: 8, marginTop: 8 }}>
                <input type="file" name="file" required accept={step === "photo" ? "image/jpeg,image/png" : "application/pdf,image/jpeg,image/png,image/webp"} className="a-input" style={{ flex: 1 }} />
                <button className="a-btn a-btn-s">{t(done ? VISA.replace : VISA.upload, locale)}</button>
              </span>
            </>
          ) : null}
        </VisaUploadForm>
      </details>
    );
  };

  // The details in sections; a finished section closes and turns grey.
  const groupDone = (fields: readonly (keyof VisaDetails)[]) => fields.every((field) => (details?.[field] ?? "").trim() && !problems[field]);
  const field = (name: (typeof DETAIL_FIELDS)[number]) => {
    const problem = problems[name];
    const value = details?.[name] ?? "";
    return (
      <label key={name} className={`a-field ${problem ? "a-field-bad" : ""}`}>
        <span>
          {t(VISA.fields[name], locale)}
          {problem ? <small style={{ color: "var(--rose)", marginLeft: 6 }}>{t(VISA.problem[problem], locale)}</small> : null}
        </span>
        {name === "maritalStatus" ? (
          <select className="a-input" name={name} defaultValue={MARITAL_STATUSES.find((item) => item.toLowerCase() === value.trim().toLowerCase()) ?? ""} disabled={!isPatient}>
            <option value="">{t(VISA.choose, locale)}</option>
            {MARITAL_STATUSES.map((item) => (
              <option key={item} value={item}>
                {t(VISA.marital[item], locale)}
              </option>
            ))}
          </select>
        ) : (
          <input
            className="a-input"
            name={name}
            type={DATE_FIELDS.includes(name) ? "date" : "text"}
            defaultValue={value}
            disabled={!isPatient}
            autoComplete={name === "fullName" ? "name" : name === "dateOfBirth" ? "bday" : name === "homeAddress" ? "street-address" : "off"}
          />
        )}
      </label>
    );
  };
  const uploadsIn = PATIENT_UPLOAD_STEPS.filter((step) => steps.includes(step)).every((step) => stateOf(visa, step).status === "done");
  const submitted = patientPartDone(visa);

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
      <div className="a-visa-top">
        <a href={`/${locale}/faq#visa`} target="_blank" rel="noopener" className="a-btn a-btn-t">
          <AppIcon name="passport" />
          {t(VISA.guide, locale)}
        </a>
        <span style={{ flex: 1 }} />
        {isPatient && granted.status !== "done" ? (
          <form action={visaRouteAction}>
            {hiddenFields}
            <input type="hidden" name="route" value="own" />
            <button className="a-btn a-btn-s">{t(VISA.switchOwn, locale)}</button>
          </form>
        ) : null}
        {isPatient && !submitted ? (
          <button form="visa-details" name="submit" value="1" className="a-btn a-btn-p" disabled={!uploadsIn} title={uploadsIn ? undefined : t(VISA.submitWhen, locale)}>
            <AppIcon name="send" />
            {t(VISA.submit, locale)}
          </button>
        ) : null}
      </div>
      <p className="a-tiny a-muted" style={{ marginTop: 10 }}>
        {t(VISA.lead, locale)}
        {isPatient && !submitted && !uploadsIn ? ` ${t(VISA.submitWhen, locale)}` : ""}
      </p>
      <p className={`a-hint ${turn?.owner === "patient" ? "a-alert" : ""}`} role="status">
        <AppIcon name={turn ? (turn.owner === "patient" ? "alert" : "clock") : "check"} />
        <span>{t(submitted && turn?.owner !== "patient" ? VISA.submitted : turn ? VISA.turn[turn.owner] : VISA.turn.done, locale)}</span>
      </p>
      {notice}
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

          {isPatient && details?.fullName && record.patient.name && !samePerson(details.fullName, record.patient.name) ? (
            <form action={passportNameAction} className="a-card a-pad" style={{ marginBottom: 12 }}>
              {hidden}
              <p style={{ fontSize: 13.5 }}>{t(VISA.nameDiffers(details.fullName, record.patient.name), locale)}</p>
              <button className="a-btn a-btn-t" style={{ marginTop: 10 }}>
                {t(VISA.usePassportName, locale)}
              </button>
            </form>
          ) : null}

          {upload("passport")}
          <form id="visa-details" action={saveVisaDetailsAction}>
            {hidden}
            {(Object.keys(DETAIL_GROUPS) as (keyof typeof DETAIL_GROUPS)[]).map((group) => {
              const fields = DETAIL_GROUPS[group];
              const done = groupDone(fields);
              return (
                <details key={group} className={`a-vsec a-sec ${done ? "done" : ""}`} open={!done}>
                  <summary>
                    <span className="a-vsec-dot">
                      <AppIcon name={done ? "check" : "edit"} />
                    </span>
                    <b>
                      {t(VISA.steps.details, locale)} · {t(VISA.groups[group], locale)}
                    </b>
                    {done ? <span className="a-pill t-ok">{t(VISA.status.done, locale)}</span> : null}
                  </summary>
                  <div className="a-vsec-body a-vsec-grid">{fields.map(field)}</div>
                </details>
              );
            })}
            {isPatient ? (
              <button className="a-btn a-btn-s" style={{ marginTop: 12 }}>
                {t(VISA.saveDetails, locale)}
              </button>
            ) : null}
          </form>

          {UPLOADS.filter((step) => step !== "passport" && steps.includes(step)).map(upload)}
          {isPatient && !submitted ? (
            <button form="visa-details" name="submit" value="1" className="a-btn a-btn-p a-w a-sec" disabled={!uploadsIn}>
              <AppIcon name="send" />
              {t(VISA.submit, locale)}
            </button>
          ) : null}
        </div>
        {checklist}
      </div>
    </AppShell>
  );
}
