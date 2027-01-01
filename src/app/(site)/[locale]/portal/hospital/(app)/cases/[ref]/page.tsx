import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Card, Chip, Empty, Notice, StageChip, field, label, primary, secondary } from "@/components/hospital-portal/ui";
import { portalData } from "@/lib/hospital-portal-session";
import { caseForHospital, doctorsAt } from "@/lib/hospital-work";
import { HOSPITAL_KINDS, KIND_LABEL, isHospitalKind, shortDate } from "@/lib/hospital-work-rules";
import { REPLY_CURRENCIES, type ReplyKind } from "@/lib/flow-rules";
import { fieldLabel, statusWords } from "@/lib/case-reader-rules";
import { visaOf } from "@/lib/visa";
import { VISA_STEPS, STEP_OWNER, stateOf, stepsFor } from "@/lib/visa-rules";
import type { JourneyItem } from "@/lib/journey-rules";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";
import { portalAssignDoctorAction, portalDateAction, portalReplyAction, portalVisaLetterAction } from "../../../actions";

export const dynamic = "force-dynamic";

const KIND: Record<ReplyKind, [string, string]> = {
  quote: ["We can treat, and this is our price", "Give the whole price below"],
  "can-treat": ["We can treat, the price follows", "You can come back and add it"],
  "need-info": ["We need more information", "Write what is missing below"],
  cannot: ["We cannot take this case", "A short reason helps the patient"],
};

const OK: Record<string, string> = {
  reply: "Reply sent. The patient and the coordinator have it. You can change it here until the patient accepts.",
  visa: "Letter uploaded. The coordinator checks it and files the visa.",
  doctor: "Treating doctor assigned. The coordinator has been told.",
  date: "Date saved. The patient's schedule and the coordinator are updated.",
};
const ERR: Record<string, string> = {
  kind: "Choose one of the four answers.",
  price: "Enter the whole price as a number.",
  note: "Write what information you need.",
  closed: "The patient has already accepted a price, so this case no longer takes replies. Please write to your Shifain coordinator.",
  slow: "Too many changes in a short time. Please try again in an hour.",
  visa: "The visa letter is not needed for this case.",
  file: "Upload the letter as a PDF, JPEG or PNG.",
  doctor: "Choose one of your hospital's doctors.",
  date: "Enter a date (and a time like 09:30, if you know it).",
};

const STEP_WORDS: Record<(typeof VISA_STEPS)[number], string> = {
  details: "Passport details",
  passport: "Passport bio page",
  photo: "Photo",
  reports: "Medical reports",
  attendants: "Attendants' passports",
  letter: "Your invitation letter",
  review: "Shifain checks the documents",
  filed: "Shifain files the application",
  granted: "e-Visa granted",
};

const STATUS_TONE = { pending: "warn", booked: "brand", done: "leaf", cancelled: "muted" } as const;
const STATUS_WORD = { pending: "proposed", booked: "confirmed", done: "done", cancelled: "cancelled" } as const;

export default async function HospitalCasePage({ params, searchParams }: { params: Promise<{ locale: string; ref: string }>; searchParams: Promise<{ r?: string; ok?: string; err?: string }> }) {
  const { locale: raw, ref } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const query = await searchParams;
  const { scope, visits } = await portalData(locale);
  const found = await caseForHospital(scope, decodeURIComponent(ref), query.r ?? null);
  if (!found) notFound();

  const { record, request, stage, view, row } = found;
  const ours = stage === "ours";
  const reply = request.reply;
  const base = `/${locale}/portal/hospital`;
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="reference" value={record._id} />
      <input type="hidden" name="requestId" value={request.id} />
    </>
  );
  const [doctors, visa] = ours ? await Promise.all([doctorsAt(request.hospitalId), Promise.resolve(visaOf(record as never))]) : [[], null];
  const stay = ((record.journey as JourneyItem[] | undefined) ?? []).filter((item) => isHospitalKind(item.kind)).sort((a, b) => (a.date ?? "9").localeCompare(b.date ?? "9"));
  const caseVisits = visits.filter((visit) => visit.reference === record._id);
  const doctorId = row.doctorId;

  return (
    <>
      <Link href={`${base}/cases`} className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand hover:underline">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" /> All cases
      </Link>

      <header className="mb-6">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{ours ? record.patient.name : `Case ${view.reference}`}</h1>
          <StageChip stage={stage} />
        </div>
        <p className="mt-1.5 text-sm text-ink-soft">
          {[view.age ? `Age ${view.age}` : null, view.sex, view.country].filter(Boolean).join(", ")} · for {row.branchName}
          {request.sentAt ? ` · sent ${shortDate(request.sentAt)}` : ""}
          {ours ? ` · Shifain case ${record._id}` : ""}
        </p>
        {!ours ? <p className="mt-1 text-sm text-ink-muted">Name and contact details are shared with you when the patient accepts your price.</p> : null}
      </header>

      {query.ok && OK[query.ok] ? <Notice tone="ok">{OK[query.ok]}</Notice> : null}
      {query.err && ERR[query.err] ? <Notice tone="error">{ERR[query.err]}</Notice> : null}

      <div className={`grid grid-cols-1 gap-6 ${ours ? "xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" : ""}`}>
        <div className="space-y-6">
          <Card title="Case file" id="file">
            {view.fields.length ? (
              <dl className="space-y-3">
                {view.fields.map((item) => (
                  <div key={item.key}>
                    <dt className="text-sm font-bold text-ink">{fieldLabel(item.key)}</dt>
                    <dd className="mt-0.5 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{item.text}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-ink-soft">The coordinator has not added the checked file yet.</p>
            )}
            {view.labs.length ? (
              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[480px] text-left text-sm">
                  <caption className="mb-2 text-left font-bold text-ink">Test results, as printed on the reports</caption>
                  <thead className="text-ink-muted">
                    <tr>
                      <th scope="col" className="py-1.5 pr-3">Test</th>
                      <th scope="col" className="py-1.5 pr-3">Result</th>
                      <th scope="col" className="py-1.5 pr-3">Laboratory&apos;s range</th>
                      <th scope="col" className="py-1.5">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {view.labs.map((lab) => (
                      <tr key={lab.id} className="border-t border-line">
                        <td className="py-1.5 pr-3">{lab.name}</td>
                        <td className="py-1.5 pr-3 font-semibold text-ink">
                          {lab.value} {lab.unit}
                        </td>
                        <td className="py-1.5 pr-3">
                          {lab.range || "—"}
                          {lab.status === "low" || lab.status === "high" ? <small className="block font-semibold text-red-700">{statusWords[lab.status]}</small> : null}
                        </td>
                        <td className="py-1.5">{lab.date ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {view.files.length ? <p className="mt-4 text-sm text-ink-soft">Reports on file: {view.files.join("; ")}. Your coordinator can send any page you need, with the name removed.</p> : null}
            {request.answer ? (
              <p className="mt-4 whitespace-pre-line rounded-xl bg-brand-tint px-4 py-3 text-sm text-ink">
                <b>The patient answered your question:</b> {view.answer}
              </p>
            ) : null}
          </Card>

          <Card title={reply ? "Your reply" : "Reply"} id="reply">
            {stage === "ours" || stage === "lost" ? (
              <>
                <p className="text-sm text-ink-soft">{stage === "ours" ? "The patient accepted your price." : ERR.closed}</p>
                {reply ? (
                  <dl className="mt-3 grid grid-cols-[9rem_1fr] gap-x-3 gap-y-1.5 text-sm">
                    <dt className="font-semibold text-ink-muted">Answer</dt>
                    <dd className="text-ink">{KIND[reply.kind][0]}</dd>
                    {reply.price !== null ? (
                      <>
                        <dt className="font-semibold text-ink-muted">Price</dt>
                        <dd className="font-bold text-ink">
                          {reply.currency} {reply.price.toLocaleString("en-US")}
                        </dd>
                      </>
                    ) : null}
                    {reply.stayDays ? (
                      <>
                        <dt className="font-semibold text-ink-muted">Days in hospital</dt>
                        <dd className="text-ink">{reply.stayDays}</dd>
                      </>
                    ) : null}
                    {reply.includes ? (
                      <>
                        <dt className="font-semibold text-ink-muted">Includes</dt>
                        <dd className="text-ink">{reply.includes}</dd>
                      </>
                    ) : null}
                  </dl>
                ) : null}
              </>
            ) : (
              <form action={portalReplyAction} className="space-y-4">
                {hidden}
                <fieldset className="space-y-2">
                  <legend className={label}>Can you treat this patient?</legend>
                  {(["quote", "can-treat", "need-info", "cannot"] as const).map((kind) => (
                    <label key={kind} className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-white p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-tint">
                      <input type="radio" name="kind" value={kind} required defaultChecked={reply?.kind === kind} className="mt-0.5 h-5 w-5 accent-[var(--color-brand)]" />
                      <span>
                        <b className="block text-sm text-ink">{KIND[kind][0]}</b>
                        <small className="text-sm text-ink-soft">{KIND[kind][1]}</small>
                      </span>
                    </label>
                  ))}
                </fieldset>
                <div className="grid gap-4 sm:grid-cols-3">
                  <label>
                    <span className={label}>Whole price</span>
                    <input name="price" inputMode="numeric" defaultValue={reply?.price ?? ""} className={field} />
                  </label>
                  <label>
                    <span className={label}>Currency</span>
                    <select name="currency" defaultValue={reply?.currency ?? "USD"} className={field}>
                      {REPLY_CURRENCIES.map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span className={label}>Days in hospital</span>
                    <input name="stayDays" inputMode="numeric" defaultValue={reply?.stayDays ?? ""} className={field} />
                  </label>
                </div>
                <label className="block">
                  <span className={label}>Treating doctor</span>
                  <input name="doctorName" defaultValue={reply?.doctorName ?? request.doctorName ?? ""} className={field} />
                </label>
                <label className="block">
                  <span className={label}>What the price includes</span>
                  <textarea name="includes" rows={2} defaultValue={reply?.includes ?? ""} className={field} />
                </label>
                <label className="block">
                  <span className={label}>Your opinion, or the information you need</span>
                  <textarea name="note" rows={4} defaultValue={reply?.note ?? ""} className={field} />
                </label>
                <button className={primary}>{reply ? "Update the reply" : "Send the reply"}</button>
              </form>
            )}
          </Card>
        </div>

        {ours ? (
          <div className="space-y-6">
            <Card title="Patient" id="patient">
              <dl className="grid grid-cols-[9rem_1fr] gap-x-3 gap-y-2 text-sm">
                <dt className="font-semibold text-ink-muted">Name</dt>
                <dd className="text-ink">{visa?.details?.fullName || record.patient.name}</dd>
                <dt className="font-semibold text-ink-muted">Nationality</dt>
                <dd className="text-ink">{visa?.details?.nationality || record.patient.country}</dd>
                {visa?.details?.passportNumber ? (
                  <>
                    <dt className="font-semibold text-ink-muted">Passport</dt>
                    <dd className="text-ink">{visa.details.passportNumber}</dd>
                  </>
                ) : null}
                <dt className="font-semibold text-ink-muted">Arrives</dt>
                <dd className="text-ink">{row.arrival ? shortDate(row.arrival) : "Not booked yet"}</dd>
                <dt className="font-semibold text-ink-muted">Accepted</dt>
                <dd className="text-ink">{row.acceptedAt ? shortDate(row.acceptedAt) : "—"}</dd>
              </dl>
              <p className="mt-3 text-xs text-ink-muted">Travel, hotel and the patient&apos;s contact stay with the Shifain coordinator, who speaks for the patient.</p>
            </Card>

            <Card title="Treating doctor" id="doctor">
              {doctors.length ? (
                <form action={portalAssignDoctorAction} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  {hidden}
                  <label className="min-w-0 flex-1">
                    <span className={label}>Doctor</span>
                    <select name="doctorId" required defaultValue={doctorId ?? ""} className={field}>
                      <option value="" disabled>
                        Choose a doctor
                      </option>
                      {doctors.map((doctor) => (
                        <option key={doctor.id} value={doctor.id}>
                          {doctor.name}
                          {doctor.specialty ? ` — ${doctor.specialty}` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button className={primary}>{doctorId ? "Change" : "Assign"}</button>
                </form>
              ) : (
                <p className="text-sm text-ink-soft">No doctors are listed for {row.branchName} on Shifain yet. Ask your coordinator to add them, or name the doctor in your reply.</p>
              )}
            </Card>

            <Card title="Dates of the stay" id="dates">
              {stay.length ? (
                <ul className="mb-5 space-y-3">
                  {stay.map((item) => (
                    <li key={item.id} className="rounded-xl border border-line p-3">
                      <details>
                        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3">
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold text-ink">{isHospitalKind(item.kind) ? KIND_LABEL[item.kind] : item.kind}</span>
                            <span className="block text-sm text-ink-soft">{item.date ? `${shortDate(item.date)}${item.time ? ` · ${item.time}` : ""}` : "No date yet"}</span>
                          </span>
                          <Chip tone={STATUS_TONE[item.status]}>{STATUS_WORD[item.status]}</Chip>
                          <span className="text-sm font-semibold text-brand">Edit</span>
                        </summary>
                        <DateForm hidden={hidden} item={item} />
                      </details>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mb-4 text-sm text-ink-soft">No dates yet. Start with the admission or the procedure.</p>
              )}
              <details className="rounded-xl bg-surface-muted p-3" open={stay.length === 0}>
                <summary className="min-h-11 cursor-pointer list-none pt-2.5 text-sm font-bold text-brand">+ Add a date</summary>
                <DateForm hidden={hidden} item={null} />
              </details>
            </Card>

            <Card title="Visa" id="visa">
              {row.visa && visa ? (
                <>
                  <p className="text-sm text-ink-soft">
                    Shifain files the e-Medical visa. {row.visa.done} of {row.visa.total} steps done.
                  </p>
                  <ol className="mt-3 space-y-1.5">
                    {stepsFor(visa).map((step) => {
                      const state = stateOf(visa, step);
                      const yours = STEP_OWNER[step] === "hospital";
                      return (
                        <li key={step} className={`flex items-center gap-2 text-sm ${yours ? "font-bold text-ink" : "text-ink-soft"}`}>
                          <span aria-hidden="true" className={`h-2.5 w-2.5 flex-none rounded-full ${state.status === "done" ? "bg-leaf" : state.status === "rejected" ? "bg-red-600" : yours && row.visa!.hospitalTurn ? "bg-saffron" : "bg-line"}`} />
                          <span className="flex-1">{STEP_WORDS[step]}</span>
                          <span className="text-xs text-ink-muted">{state.status === "done" ? "Done" : state.status === "rejected" ? "Sent back" : yours && row.visa!.hospitalTurn ? "Your turn" : "Pending"}</span>
                        </li>
                      );
                    })}
                  </ol>
                  {row.visa.letter.status === "done" ? (
                    <p className="mt-4 text-sm text-ink-soft">Your letter is in. You can replace it below if something changed.</p>
                  ) : row.visa.waitingForPatient ? (
                    <p className="mt-4 text-sm text-ink-soft">The patient is still sending their documents. You will be asked for the letter once they are in, and can upload it now if it is ready.</p>
                  ) : (
                    <p className="mt-4 rounded-xl bg-saffron-tint px-3 py-2 text-sm font-semibold text-[#a65a07]">
                      Your turn: the invitation letter on your letterhead, naming the patient as in the passport, the passport number and the treatment dates{visa.attendants ? `, and the ${visa.attendants} attendant${visa.attendants > 1 ? "s" : ""}` : ""}.
                    </p>
                  )}
                  <form action={portalVisaLetterAction} encType="multipart/form-data" className="mt-4 flex flex-col gap-3 sm:flex-row">
                    {hidden}
                    <label className="min-w-0 flex-1">
                      <span className="sr-only">Invitation letter</span>
                      <input type="file" name="file" required accept="application/pdf,image/jpeg,image/png" className="w-full min-h-11 rounded-xl border border-line bg-white px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-tint file:px-3 file:py-1.5 file:font-semibold file:text-brand-deep" />
                    </label>
                    <button className={primary}>Upload letter</button>
                  </form>
                </>
              ) : (
                <p className="text-sm text-ink-soft">Nothing is needed from you for the visa: the patient has their own, needs none, or has not chosen yet.</p>
              )}
            </Card>

            <Card title="Doctor visits" id="visits">
              {caseVisits.length ? (
                <ul className="space-y-2 text-sm">
                  {caseVisits.map((visit) => (
                    <li key={visit.id} className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">
                        {shortDate(visit.date)} · {visit.start}
                      </span>
                      <span className="text-ink-soft">{visit.doctorName ?? "Doctor"}</span>
                      <Chip tone={visit.status === "confirmed" ? "leaf" : visit.status === "requested" ? "warn" : "muted"}>{visit.status.replace("_", " ")}</Chip>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty title="No doctor visits booked" />
              )}
              <Link href={`${base}/schedule`} className={`${secondary} mt-4`}>
                Open the schedule
              </Link>
            </Card>
          </div>
        ) : null}
      </div>
    </>
  );
}

function DateForm({ hidden, item }: { hidden: React.ReactNode; item: JourneyItem | null }) {
  return (
    <form action={portalDateAction} className="mt-3 grid gap-3 sm:grid-cols-2">
      {hidden}
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      <label>
        <span className={label}>What</span>
        <select name="kind" defaultValue={item?.kind ?? "admission"} disabled={Boolean(item)} className={field}>
          {HOSPITAL_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {KIND_LABEL[kind]}
            </option>
          ))}
        </select>
        {item ? <input type="hidden" name="kind" value={item.kind} /> : null}
      </label>
      <label>
        <span className={label}>Status</span>
        <select name="status" defaultValue={item?.status ?? "booked"} className={field}>
          <option value="pending">Proposed</option>
          <option value="booked">Confirmed</option>
          <option value="done">Done</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </label>
      <label>
        <span className={label}>Date</span>
        <input type="date" name="date" required defaultValue={item?.date ?? ""} className={field} />
      </label>
      <label>
        <span className={label}>Time (optional)</span>
        <input type="time" name="time" defaultValue={item?.time ?? ""} className={field} />
      </label>
      <label className="sm:col-span-2">
        <span className={label}>Note for the patient (optional)</span>
        <input name="detail" defaultValue={item?.detail ?? ""} placeholder="Ward, floor, fasting from midnight…" className={field} />
      </label>
      <div className="sm:col-span-2">
        <button className={primary}>Save date</button>
      </div>
    </form>
  );
}
