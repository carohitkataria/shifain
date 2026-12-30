import { CIcon } from "@/components/console/CIcon";
import { area, btn, field, label } from "@/components/console/ui";
import { contactAction } from "@/lib/queue-actions";
import { CONTACT_WAYS, type ContactWay, type DeskLog } from "@/lib/queue-rules";

const WAY: Record<ContactWay, string> = { phone: "Phone", whatsapp: "WhatsApp", telegram: "Telegram", email: "Email", app: "Patient app" };
export const indiaClock = (iso: string) => `${new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })}`;

/** Every call and message to the patient, and the form for the next one. Answered or not is the one thing asked first. */
export function ContactLog({ id, back, desk }: { id: string; back: string; desk?: DeskLog | null }) {
  const contacts = [...(desk?.contacts ?? [])].reverse();
  const known = contacts.find((item) => item.reached);
  return (
    <div>
      {desk?.handover ? (
        <p className="mb-2.5 rounded-lg bg-surface-muted px-3 py-2 text-[13px]">
          <b className="font-semibold">Given back by {desk.handover.by}</b> · {indiaClock(desk.handover.at)}
          <span className="block text-ink-soft">{desk.handover.note}</span>
        </p>
      ) : null}
      <form action={contactAction} className="grid gap-x-3 sm:grid-cols-2">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="back" value={back} />
        <label className={label}>
          How
          <select name="way" className={field}>
            {CONTACT_WAYS.map((way) => (
              <option key={way} value={way}>
                {WAY[way]}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Language they speak
          <input name="language" defaultValue={known?.language ?? ""} className={field} />
        </label>
        <label className={label}>
          Best time to call
          <input name="bestTime" defaultValue={known?.bestTime ?? ""} placeholder="After 5 pm, Nairobi" className={field} />
        </label>
        <label className={label}>
          Next call (India time)
          <input name="next" type="datetime-local" className={field} />
        </label>
        <label className={`${label} sm:col-span-2`}>
          What was agreed
          <textarea name="note" className={`${area} !min-h-[52px]`} />
        </label>
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
          <button name="reached" value="yes" className={btn.primary}>
            <CIcon name="check" size={16} />
            We spoke
          </button>
          <button name="reached" value="no" className={btn.ghost}>
            <CIcon name="x" size={16} />
            No answer
          </button>
          <span className="text-xs text-ink-muted">Without a time, an unanswered call comes back the next morning at 10:00.</span>
        </div>
      </form>
      {desk?.nextCallAt ? <p className="mt-3 text-[13px] font-semibold text-ink">Next call: {indiaClock(desk.nextCallAt)} in India</p> : null}
      {contacts.length ? (
        <ul className="mt-2 divide-y divide-surface-muted text-[13px]">
          {contacts.map((item) => (
            <li key={item.at} className="flex gap-2 py-1.5">
              <span className={item.reached ? "text-leaf" : "text-ink-muted"} title={item.reached ? "Spoke" : "No answer"}>
                <CIcon name={item.reached ? "check" : "x"} size={16} />
              </span>
              <span className="min-w-0">
                <b className="font-semibold">{item.reached ? "Spoke" : "No answer"}</b> · {WAY[item.way]} · {item.by} · {indiaClock(item.at)}
                {[item.language, item.bestTime].filter(Boolean).map((part) => ` · ${part}`)}
                {item.note ? <span className="block text-ink-soft">{item.note}</span> : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
