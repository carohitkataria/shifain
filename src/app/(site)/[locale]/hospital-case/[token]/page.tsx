import type { Metadata } from "next";
import { Logo } from "@/components/Logo";
import { fieldLabel, statusWords } from "@/lib/case-reader-rules";
import { hospitalView, requestForToken } from "@/lib/case-options";
import { isDatabaseConfigured } from "@/lib/db";
import { REPLY_CURRENCIES, flowOf, type ReplyKind } from "@/lib/flow-rules";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n";
import { hospitalReplyAction } from "./actions";

export const dynamic = "force-dynamic";
// A private link: never in search results, and never passed on to a site opened from here.
export const metadata: Metadata = { title: "Case for your opinion", robots: { index: false, follow: false }, referrer: "no-referrer" };

const KIND: Record<ReplyKind, [string, string]> = {
  quote: ["We can treat, and this is our price", "Give the whole price below"],
  "can-treat": ["We can treat, the price follows", "You can use this link again to add it"],
  "need-info": ["We need more information", "Write what is missing below"],
  cannot: ["We cannot take this case", "A short reason helps the patient"],
};
const ERRORS: Record<string, string> = {
  kind: "Choose one of the four answers.",
  price: "Enter the whole price as a number.",
  note: "Write what information you need.",
  closed: "The patient has already accepted a price, so this case no longer takes replies. Please write to your Shifain coordinator.",
  slow: "Too many replies in a short time. Please try again in an hour.",
};
const field = "w-full min-h-11 rounded-xl border border-line bg-white px-3 py-2 text-base text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-tint sm:text-sm";
const label = "mb-1.5 block text-sm font-semibold text-ink";

/**
 * What a hospital sees of a case: the checked file with no name or contact,
 * and a form to answer it. Reached only by the link emailed to the hospital's
 * own address (valid 30 days). In English, like the visa letter emails.
 */
export default async function HospitalCasePage({ params, searchParams }: { params: Promise<{ locale: string; token: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { locale: raw, token } = await params;
  const locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const query = await searchParams;
  const found = isDatabaseConfigured() ? await requestForToken(token).catch(() => null) : null;

  if (!found) {
    return (
      <main id="main" className="mx-auto max-w-2xl px-4 py-16" lang="en">
        <Logo />
        <h1 className="mt-8 text-2xl font-extrabold text-ink">This link has expired</h1>
        <p className="mt-3 text-ink-soft">Please ask your Shifain coordinator for a new one.</p>
      </main>
    );
  }
  const { record, request } = found;
  const view = hospitalView(record, request);
  const reply = request.reply;
  const closed = Boolean(flowOf(record).accepted);

  return (
    <main id="main" className="bg-surface-muted px-4 py-8" lang="en">
      <div className="mx-auto max-w-3xl space-y-5">
        <Logo />
        <header>
          <p className="text-sm font-semibold text-ink-soft">
            Case {view.reference} · for {request.hospitalName}
            {view.doctorName ? ` · ${view.doctorName}` : ""}
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">A patient would like your opinion and a price</h1>
          <p className="mt-2 text-ink-soft">{[view.age ? `Age ${view.age}` : null, view.sex, view.country].filter(Boolean).join(", ")}. Name and contact details are shared with you when the patient accepts.</p>
        </header>

        {query.ok ? <p role="status" className="rounded-xl bg-leaf-tint px-4 py-3 font-semibold text-leaf">Thank you. The patient and the coordinator have your reply. You can change it here until the patient accepts.</p> : null}

        <section className="card p-5 sm:p-6">
          <h2 className="text-lg font-extrabold text-ink">Case file</h2>
          <dl className="mt-3 space-y-3">
            {view.fields.map((item) => (
              <div key={item.key}>
                <dt className="text-sm font-bold text-ink">{fieldLabel(item.key)}</dt>
                <dd className="mt-0.5 whitespace-pre-line text-ink-soft">{item.text}</dd>
              </div>
            ))}
          </dl>
          {view.labs.length ? (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[480px] text-left text-sm">
                <caption className="mb-2 text-left font-bold text-ink">Test results, as printed on the reports</caption>
                <thead className="text-ink-muted">
                  <tr>
                    <th className="py-1.5 pr-3">Test</th>
                    <th className="py-1.5 pr-3">Result</th>
                    <th className="py-1.5 pr-3">Laboratory&apos;s range</th>
                    <th className="py-1.5">Date</th>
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
        </section>

        <section id="reply" className="card scroll-mt-6 p-5 sm:p-6">
          <h2 className="text-lg font-extrabold text-ink">{reply ? "Your reply" : "Reply"}</h2>
          {query.err && ERRORS[query.err] ? <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{ERRORS[query.err]}</p> : null}
          {closed ? (
            <p className="mt-3 text-ink-soft">{flowOf(record).accepted!.requestId === request.id ? "The patient has accepted your price. Your coordinator will write to you about the dates." : ERRORS.closed}</p>
          ) : (
            <form action={hospitalReplyAction} className="mt-4 space-y-4">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="token" value={token} />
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
              <button className="btn btn-primary">Send the reply</button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
