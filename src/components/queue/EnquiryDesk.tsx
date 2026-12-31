import Link from "next/link";
import { CIcon } from "@/components/console/CIcon";
import { ScrollToEnd } from "@/components/console/client";
import { Box, Empty, Note, area, btn, field, label } from "@/components/console/ui";
import { phonesMatch } from "@/lib/access-rules";
import { allCases, consoleCoordinators, threadOf } from "@/lib/console";
import { COUNTRIES } from "@/lib/countries";
import type { DeskActor } from "@/lib/desk";
import type { Enquiry } from "@/lib/enquiries";
import { assignAction, enquiryCaseAction, enquiryCloseAction, enquiryReplyAction, releaseAction, takeAction } from "@/lib/queue-actions";
import { holderOf } from "@/lib/queue";
import { ContactLog, indiaClock } from "./ContactLog";

const CAME: Record<Enquiry["kind"], string> = { web: "Website chat", telegram: "Telegram", lead: "Lead" };

/** Somebody with no case yet: read what they wrote, answer, call, then open a case or close it. */
export async function EnquiryDesk({ item, actor, back, preview = false }: { item: Enquiry; actor: DeskActor; back: string; preview?: boolean }) {
  const hidden = (
    <>
      <input type="hidden" name="id" value={item.key} />
      <input type="hidden" name="back" value={back} />
    </>
  );
  if (preview) {
    return (
      <Box className="max-w-xl">
        <p className="text-[13.5px] font-semibold text-ink">{item.label}</p>
        <p className="mb-3 mt-1 text-[13px] text-ink-soft">{[CAME[item.kind], item.country, item.need].filter(Boolean).join(" · ")}</p>
        <form action={takeAction} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="id" value={item.key} />
          <button className={btn.primary}>Take it</button>
          <span className="text-xs text-ink-muted">{item.caseReference ? "They already have a case. You take both." : "The messages and the number open once it is yours."}</span>
        </form>
      </Box>
    );
  }

  const [messages, cases, team] = await Promise.all([item.kind === "lead" ? Promise.resolve([]) : threadOf(`${item.kind}:${item.source}`), item.phone ? allCases() : Promise.resolve([]), actor.kind === "admin" ? consoleCoordinators() : Promise.resolve([])]);
  const holder = actor.kind === "admin" ? await holderOf(item) : null;
  const known = item.hold?.caseReference ?? item.caseReference;
  // The same number on a case already: probably the same person, so not a second case.
  const same = known || !item.phone ? null : cases.find((record) => record.status !== "closed" && phonesMatch(record.patient.phone, item.phone));
  const casePath = (reference: string) => `/${actor.kind === "admin" ? "admin/cases" : "coordinator"}/${encodeURIComponent(reference)}`;
  const digits = item.phone?.replace(/[^\d+]/g, "");
  return (
    <div className="grid items-start gap-3 lg:grid-cols-[1.2fr_1fr]">
      <div className="space-y-3">
        <Box
          title={item.label ?? CAME[item.kind]}
          right={
            digits ? (
              <span className="flex">
                <a href={`tel:${digits}`} aria-label="Call" title="Call" className="c-icon grid">
                  <CIcon name="phone" size={18} />
                </a>
                <a href={`https://wa.me/${digits.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" title="WhatsApp" className="c-icon grid">
                  <CIcon name="wa" size={18} />
                </a>
              </span>
            ) : null
          }
        >
          <p className="text-[13px] text-ink-soft">{[CAME[item.kind], item.phone ?? "No number yet", item.email, item.country, item.need, indiaClock(item.at)].filter(Boolean).join(" · ")}</p>
          {known ? (
            <p className="mt-2 text-[13px]">
              Case <Link href={casePath(known)} className="font-bold text-brand">{known}</Link>
            </p>
          ) : null}
        </Box>
        {item.kind !== "lead" ? (
          <Box title="Messages">
            <ScrollToEnd className="flex max-h-[420px] flex-col gap-2 overflow-y-auto rounded-lg bg-[#f6f6fb] p-3">
              {messages.length === 0 ? <Empty>No messages yet.</Empty> : null}
              {messages.map((message) => (
                <div key={message.id} className={`max-w-[82%] rounded-2xl px-3 py-2 text-[13.5px] ${message.out ? "self-end rounded-br-md bg-brand text-white" : "self-start rounded-bl-md border border-line bg-white text-ink"}`}>
                  <p className="whitespace-pre-line break-words">{message.text}</p>
                  <small className={`mt-1 block text-[11px] ${message.out ? "text-white/80" : "text-ink-muted"}`}>
                    {message.who ? `${message.who} · ` : ""}
                    {indiaClock(message.at)}
                  </small>
                </div>
              ))}
            </ScrollToEnd>
            <form action={enquiryReplyAction} className="mt-2.5 flex items-end gap-2">
              {hidden}
              <textarea name="text" required rows={2} aria-label="Your reply" placeholder="Your reply" className={`${area} !min-h-[52px]`} />
              <button className={btn.primary}>
                <CIcon name="send" size={16} />
                Send
              </button>
            </form>
          </Box>
        ) : null}
        <section id="contact" className="scroll-mt-28">
          <Box title="Calls">
            <ContactLog id={item.key} back={back} desk={item.hold?.desk} />
          </Box>
        </section>
      </div>

      <div className="space-y-3">
        {known ? null : (
          <Box title="Open a case">
            {same ? (
              <div className="mb-3">
                <Note icon="users">
                  This number is already on case{" "}
                  {actor.kind === "admin" || same.care?.coordinatorId === actor.user._id ? (
                    <Link href={casePath(same._id)} className="font-bold text-brand">
                      {same._id}
                    </Link>
                  ) : (
                    same._id
                  )}
                  . Check before opening another.
                </Note>
              </div>
            ) : null}
            <form action={enquiryCaseAction} className="grid gap-x-3 sm:grid-cols-2">
              {hidden}
              <label className={label}>
                Name
                <input name="name" required defaultValue={item.name ?? ""} className={field} />
              </label>
              <label className={label}>
                Mobile, with country code
                <input name="phone" type="tel" required defaultValue={item.phone ?? ""} className={field} />
              </label>
              <label className={label}>
                Country
                <input name="country" required list="enquiry-countries" defaultValue={item.country ?? ""} className={field} />
                <datalist id="enquiry-countries">
                  {COUNTRIES.map((country) => (
                    <option key={country.code} value={country.name} />
                  ))}
                </datalist>
              </label>
              <label className={label}>
                Email (optional)
                <input name="email" type="email" defaultValue={item.email ?? ""} className={field} />
              </label>
              <label className={label}>
                Language they read
                <select name="locale" className={field}>
                  <option value="en">English</option>
                  <option value="ru">Russian</option>
                  <option value="uz">Uzbek</option>
                </select>
              </label>
              <label className={`${label} sm:col-span-2`}>
                What they need
                <textarea name="need" defaultValue={item.need ?? ""} className={area} />
              </label>
              <button className={`${btn.primary} sm:col-span-2`}>Open the case</button>
            </form>
          </Box>
        )}
        <Box title="Close it">
          <form action={enquiryCloseAction} className="flex gap-2">
            {hidden}
            <input name="why" required aria-label="Why it can be closed" placeholder="Why: wrong number, only a question…" className={field} />
            <button className={btn.ghost}>Close</button>
          </form>
        </Box>
        {actor.kind === "coordinator" ? (
          item.hold?.coordinatorId ? (
            <Box title="Give it back">
              <form action={releaseAction} className="flex gap-2">
                {hidden}
                <input name="why" required aria-label="Why, for whoever takes it next" placeholder="Why, for whoever takes it next" className={field} />
                <button className={btn.ghost}>Give back</button>
              </form>
            </Box>
          ) : null
        ) : (
          <Box title="Who has it">
            <form action={assignAction} className="flex gap-2">
              {hidden}
              <select name="coordinatorId" defaultValue={holder ?? ""} aria-label="Coordinator" className={field}>
                <option value="">Nobody yet</option>
                {team.map((member) => (
                  <option key={member._id} value={member._id}>
                    {member.name}
                  </option>
                ))}
              </select>
              <button className={btn.ghost}>Save</button>
            </form>
          </Box>
        )}
      </div>
    </div>
  );
}
