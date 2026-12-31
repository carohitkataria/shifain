import { CASE_FIELDS, IDENTITY_FIELDS, LONG_FIELDS, fieldLabel, statusWords, toCheck, type CaseField } from "@/lib/case-reader-rules";
import { caseFileOf, hospitalView, portalHospitalIds, rankedHospitals } from "@/lib/case-options";
import { REPLY_CURRENCIES, REPLY_KINDS, flowOf, type ReplyKind } from "@/lib/flow-rules";
import type { JourneyCase } from "@/lib/journey";
import { deskAddHospitalAction, deskCaseFileAction, deskHospitalReplyAction, deskSendHospitalAction } from "@/lib/desk-actions";

const field = "w-full min-w-0 rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-tint";
const label = "mb-1 block text-xs font-bold text-ink-soft";
const button = "inline-flex min-h-10 items-center rounded-lg px-3.5 text-sm font-bold";
const solid = `${button} bg-brand text-white hover:bg-brand-deep`;
const plain = `${button} border border-line bg-white text-ink hover:bg-surface-muted`;

const REPLY_LABEL: Record<ReplyKind, string> = { "can-treat": "Can treat, price to follow", "need-info": "Needs more information", quote: "Confirmed price", cannot: "Cannot take the case" };

/**
 * The case file at the desk: compare what the AI read with the reports, tick
 * it as checked, and send it to a hospital. Shows exactly what the hospital
 * will read, and the hospitals' answers. Used by the console and the care desk.
 */
export async function CaseFileDesk({ record, back }: { record: JourneyCase; back: string }) {
  const file = caseFileOf(record);
  const flow = flowOf(record);
  const { ranked } = await rankedHospitals(record);
  const hospitals = ranked.map((item) => item.hospital);
  const note = new Map(ranked.map((item) => [item.hospital._id, item.excels ? ` · centre of excellence: ${item.excels.en}` : item.fit === "none" ? " · not listed for this condition" : ""]));
  const email = new Map(hospitals.map((item) => [item._id, item.internationalDesk?.email ?? null]));
  const portal = await portalHospitalIds([...hospitals, ...flow.requests.map((request) => ({ _id: request.hospitalId, groupId: hospitals.find((item) => item._id === request.hospitalId)?.groupId ?? null }))]);
  const free = hospitals.filter((item) => !flow.requests.some((request) => request.hospitalId === item._id));
  const waiting = toCheck(file);
  const view = hospitalView(record, flow.requests[0] ?? { id: "preview", hospitalId: "", hospitalName: "", city: null, doctorId: null, doctorName: null, createdAt: "", sentAt: null, reply: null });
  const hidden = (
    <>
      <input type="hidden" name="reference" value={record._id} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="anchor" value="case-file" />
    </>
  );
  const page = (fieldName: CaseField) => {
    const source = file.sources[fieldName];
    return source && file.files.some((item) => item.fileId === source.fileId) ? (
      <a href={`/api/admin/report/${record._id}/${record._id}-${source.fileId}${source.page ? `#page=${source.page}` : ""}`} target="_blank" rel="noopener noreferrer" className="ml-2 font-semibold text-brand underline">
        see the page
      </a>
    ) : null;
  };
  const sharing = Boolean(record.consentAt || flow.sharingAt);

  return (
    <div className="space-y-4" id="case-file">
      <p className={`rounded-lg px-3.5 py-2.5 text-sm font-semibold ${file.checkedAt ? "bg-leaf-tint text-leaf" : "bg-saffron-tint text-saffron"}`}>
        {file.checkedAt ? `Checked by ${file.checkedBy ?? "the desk"} on ${file.checkedAt.slice(0, 10)}. It can be sent to a hospital.` : `Not checked yet${waiting ? `: ${waiting} marked value${waiting === 1 ? "" : "s"} to compare with the reports` : ""}. A hospital can only be sent a checked file.`}
      </p>

      <form action={deskCaseFileAction} className="space-y-3">
        {hidden}
        <div className="grid gap-3 sm:grid-cols-2">
          {CASE_FIELDS.filter((key) => !(IDENTITY_FIELDS as readonly string[]).includes(key)).map((key) => {
            const mark = file.marks[key];
            const long = (LONG_FIELDS as readonly string[]).includes(key);
            const changed = file.values[key] && file.values[key] !== file.english[key];
            const tone = mark?.level === "red" ? "!border-red-500 bg-red-50" : mark ? "!border-saffron bg-saffron-tint" : "";
            return (
              <label key={key} className={long ? "sm:col-span-2" : ""}>
                <span className={label}>
                  {fieldLabel(key)}
                  {mark ? <span className={mark.level === "red" ? "ml-2 text-red-700" : "ml-2 text-saffron"}>{mark.why === "differs" ? "reports differ" : mark.why === "missing" ? "missing" : "unclear"}</span> : null}
                  {page(key)}
                </span>
                {long ? <textarea name={`f-${key}`} defaultValue={file.english[key]} rows={key === "summary" ? 4 : 2} className={`${field} ${tone}`} /> : <input name={`f-${key}`} defaultValue={file.english[key]} className={`${field} ${tone}`} />}
                {changed && long ? <span className="mt-1 block whitespace-pre-line text-xs text-ink-muted">Patient&apos;s text: {file.values[key]}</span> : null}
              </label>
            );
          })}
        </div>
        {file.labs.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-xs text-ink-muted">
                <tr>
                  <th className="py-1.5 pr-3">Test</th>
                  <th className="py-1.5 pr-3">Result</th>
                  <th className="py-1.5 pr-3">Lab&apos;s range</th>
                  <th className="py-1.5 pr-3">Date</th>
                  <th className="py-1.5">Page</th>
                </tr>
              </thead>
              <tbody>
                {file.labs.map((lab) => (
                  <tr key={lab.id} className={`border-t border-line ${lab.mark ? (lab.mark.level === "red" ? "bg-red-50" : "bg-saffron-tint") : ""}`}>
                    <td className="py-1.5 pr-3">{lab.name}</td>
                    <td className="py-1.5 pr-3">
                      <span className="flex items-center gap-1.5">
                        <input name={`l-${lab.id}`} defaultValue={lab.value} aria-label={`${lab.name} result`} className={`${field} !w-24`} /> {lab.unit}
                      </span>
                    </td>
                    <td className="py-1.5 pr-3">
                      {lab.range || "—"} {lab.status === "low" || lab.status === "high" ? <b className="block text-xs text-red-700">{statusWords[lab.status]}</b> : null}
                    </td>
                    <td className="py-1.5 pr-3">{lab.date ?? "—"}</td>
                    <td className="py-1.5">
                      {file.files.some((item) => item.fileId === lab.fileId) ? (
                        <a href={`/api/admin/report/${record._id}/${record._id}-${lab.fileId}${lab.page ? `#page=${lab.page}` : ""}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline">
                          Open
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        <label className="flex items-start gap-2 text-sm font-semibold text-ink">
          <input type="checkbox" name="checked" value="yes" defaultChecked={Boolean(file.checkedAt)} className="mt-0.5 h-4 w-4" />I compared the key values and marked fields with the original reports.
        </label>
        <button className={solid}>Save the case file</button>
      </form>

      <details className="rounded-xl border border-line bg-white p-4">
        <summary className="cursor-pointer text-sm font-bold text-brand">What the hospital will read (no name, no phone)</summary>
        <dl className="mt-3 space-y-2 text-sm">
          <div>
            <dt className="font-bold">Patient</dt>
            <dd>{[view.age, view.sex, view.country].filter(Boolean).join(", ") || "—"}</dd>
          </div>
          {view.fields.map((item) => (
            <div key={item.key}>
              <dt className="font-bold">{fieldLabel(item.key)}</dt>
              <dd className="whitespace-pre-line">{item.text}</dd>
            </div>
          ))}
        </dl>
      </details>

      <section>
        <h3 className="text-sm font-extrabold text-ink">Hospitals</h3>
        <p className="mt-1 text-sm text-ink-soft">
          {flow.choice ? (flow.choice.hospitalId ? `The patient chose ${flow.choice.hospitalName}${flow.choice.doctorName ? `, ${flow.choice.doctorName}` : " and asks you to choose the doctor"}.` : "The patient asks you to choose the hospital.") : "The patient has not chosen yet."}
          {sharing ? "" : " They have not agreed to share the file with hospitals yet, so it cannot be sent."}
        </p>
        <ul className="mt-3 space-y-3">
          {flow.requests.map((request) => {
            const to = email.get(request.hospitalId);
            const onPortal = portal.has(request.hospitalId);
            const accepted = flow.accepted?.requestId === request.id;
            return (
              <li key={request.id} className="rounded-xl border border-line bg-white p-4 text-sm">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="min-w-0 flex-1">
                    <b>{request.hospitalName}</b>
                    <small className="block text-ink-muted">
                      {[request.doctorName, request.sentAt ? `sent ${request.sentAt.slice(0, 10)}` : "not sent", to ?? (onPortal ? null : "no email on the hospital's record"), onPortal ? "on the hospital portal" : null].filter(Boolean).join(" · ")}
                    </small>
                  </span>
                  {accepted ? <b className="text-leaf">Accepted by the patient</b> : null}
                  {!flow.accepted ? (
                    <form action={deskSendHospitalAction}>
                      {hidden}
                      <input type="hidden" name="request" value={request.id} />
                      <button className={request.sentAt ? plain : solid} disabled={!file.checkedAt || !(to || onPortal) || !sharing}>
                        {request.sentAt ? "Send again" : "Send the case file"}
                      </button>
                    </form>
                  ) : null}
                </div>
                {request.reply ? (
                  <p className="mt-2 whitespace-pre-line">
                    <b>{REPLY_LABEL[request.reply.kind]}</b>
                    {request.reply.price !== null ? ` · ${request.reply.currency} ${request.reply.price.toLocaleString("en-US")}` : ""}
                    {[request.reply.stayDays ? `${request.reply.stayDays} days` : null, request.reply.doctorName, request.reply.includes, request.reply.note].filter(Boolean).map((item) => ` · ${item}`)}
                  </p>
                ) : null}
                {request.answer ? <p className="mt-2 whitespace-pre-line text-ink-soft">Patient answered: {request.answer.text}</p> : null}
                {!flow.accepted ? (
                  <details className="mt-2">
                    <summary className="cursor-pointer font-bold text-brand">Enter a reply they gave by phone or email</summary>
                    <form action={deskHospitalReplyAction} className="mt-3 grid gap-3 sm:grid-cols-3">
                      {hidden}
                      <input type="hidden" name="request" value={request.id} />
                      <label className="sm:col-span-3">
                        <span className={label}>Reply</span>
                        <select name="kind" defaultValue={request.reply?.kind ?? "quote"} className={field}>
                          {REPLY_KINDS.map((kind) => (
                            <option key={kind} value={kind}>
                              {REPLY_LABEL[kind]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span className={label}>Whole price</span>
                        <input name="price" inputMode="numeric" defaultValue={request.reply?.price ?? ""} className={field} />
                      </label>
                      <label>
                        <span className={label}>Currency</span>
                        <select name="currency" defaultValue={request.reply?.currency ?? "USD"} className={field}>
                          {REPLY_CURRENCIES.map((item) => (
                            <option key={item}>{item}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span className={label}>Days in hospital</span>
                        <input name="stayDays" inputMode="numeric" defaultValue={request.reply?.stayDays ?? ""} className={field} />
                      </label>
                      <label>
                        <span className={label}>Doctor</span>
                        <input name="doctorName" defaultValue={request.reply?.doctorName ?? request.doctorName ?? ""} className={field} />
                      </label>
                      <label className="sm:col-span-2">
                        <span className={label}>What the price includes</span>
                        <input name="includes" defaultValue={request.reply?.includes ?? ""} className={field} />
                      </label>
                      <label className="sm:col-span-3">
                        <span className={label}>Note or question for the patient</span>
                        <textarea name="note" rows={2} defaultValue={request.reply?.note ?? ""} className={field} />
                      </label>
                      <button className={`${plain} justify-self-start`}>Save the reply</button>
                    </form>
                  </details>
                ) : null}
              </li>
            );
          })}
        </ul>
        {!flow.accepted && free.length ? (
          <form action={deskAddHospitalAction} className="mt-3 flex flex-wrap gap-2">
            {hidden}
            <select name="hospitalId" required defaultValue="" aria-label="Hospital" className={`${field} max-w-sm flex-1`}>
              <option value="" disabled>
                Ask another hospital…
              </option>
              {free.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                  {note.get(item._id)}
                  {item.internationalDesk?.email ? "" : portal.has(item._id) ? " (portal only)" : " (no email)"}
                </option>
              ))}
            </select>
            <button className={plain}>Add</button>
          </form>
        ) : null}
      </section>
    </div>
  );
}
