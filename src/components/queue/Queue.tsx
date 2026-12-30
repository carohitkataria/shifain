import Link from "next/link";
import { CIcon } from "@/components/console/CIcon";
import { Av, Chip, Empty, FChip, btn, initialsOf } from "@/components/console/ui";
import type { DeskActor } from "@/lib/desk";
import { assignAction, takeAction } from "@/lib/queue-actions";
import { DESK_STEPS, QUEUE_VIEWS, clock, inQueueView, type QueueRow, type QueueView } from "@/lib/queue-rules";

type Member = { _id: string; name: string; status?: string };
const VIEW: Record<QueueView, { label: string; icon: string; empty: string }> = {
  now: { label: "Do now", icon: "list", empty: "Nothing waits on you. New cases show here by themselves." },
  take: { label: "To take", icon: "user-plus", empty: "Every case has a coordinator." },
  late: { label: "Late", icon: "clock", empty: "Nothing is late." },
  waiting: { label: "Waiting on others", icon: "repeat", empty: "Nobody else is holding anything up." },
  old: { label: "Older", icon: "calendar", empty: "No backlog." },
};
const KIND: Record<QueueRow["kind"], string> = { case: "Case", draft: "Unfinished form", web: "Website chat", telegram: "Telegram", lead: "Lead" };

/** Who holds it, and for the owner the way to hand it to someone else. */
function Owner({ row, actor, team, back }: { row: QueueRow; actor: DeskActor; team: Member[]; back: string }) {
  if (actor.kind !== "admin") return null;
  const holder = team.find((item) => item._id === row.ownerId);
  return (
    <details name="assign" className="group/own relative shrink-0">
      <summary aria-label={holder ? `${holder.name} holds ${row.name}: hand over` : `Assign ${row.name}`} title={holder ? `${holder.name}: hand over` : "Assign"} className="flex min-h-8 cursor-pointer list-none items-center rounded-full pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden">
        {row.ownerId ? <Av text={initialsOf(holder?.name ?? "?")} size="sm" /> : <span className={`${btn.primary} ${btn.sm}`}>Assign</span>}
      </summary>
      <form action={assignAction} className="absolute right-0 top-full z-20 mt-1 min-w-[190px] rounded-xl border border-line bg-white p-1.5 shadow-[0_12px_32px_rgba(30,32,50,.16)]">
        <input type="hidden" name="id" value={row.id} />
        <input type="hidden" name="back" value={back} />
        {team
          .filter((item) => item._id !== row.ownerId && (item.status ?? "active") === "active")
          .map((item) => (
            <button key={item._id} name="coordinatorId" value={item._id} className="flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-[13px] font-semibold text-ink-soft hover:bg-surface-muted hover:text-ink pointer-coarse:min-h-11">
              <Av text={initialsOf(item.name)} size="sm" />
              {item.name}
            </button>
          ))}
        {row.ownerId ? (
          <button name="coordinatorId" value="" className="flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-[13px] font-semibold text-ink-soft hover:bg-surface-muted hover:text-ink pointer-coarse:min-h-11">
            <CIcon name="undo" size={16} />
            Back in the queue
          </button>
        ) : null}
        {team.length === 0 ? <p className="px-2 py-1.5 text-xs text-ink-muted">Add a coordinator under Settings, Team &amp; logins.</p> : null}
      </form>
    </details>
  );
}

/** One patient, one step, one clock. */
export function QueueLine({ row, actor, team, back, now }: { row: QueueRow; actor: DeskActor; team: Member[]; back: string; now: number }) {
  const time = clock(row.step.due, now);
  const digits = row.phone?.replace(/[^\d+]/g, "");
  const stage = row.step.no ? `Step ${row.step.no} of ${DESK_STEPS.length}: ${DESK_STEPS[row.step.no - 1]}` : null;
  return (
    <li className="flex items-center gap-1.5 border-b border-surface-muted py-0.5 last:border-b-0">
      <Link href={row.href} className="group flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-1.5">
        <Chip icon={row.step.icon} tone={row.step.tone} small />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[13.5px] font-bold leading-snug text-ink group-hover:text-brand sm:line-clamp-1">
            {row.step.label}
            {row.more > 0 ? <span className="ml-1.5 text-xs font-semibold text-ink-muted">and {row.more} more</span> : null}
          </span>
          <span className="block truncate text-xs text-ink-muted">
            <b className="font-semibold text-ink-soft">{row.name}</b>
            {[row.need, row.country, row.kind === "case" ? null : KIND[row.kind]].filter(Boolean).map((item) => ` · ${item}`)}
          </span>
        </span>
        {stage ? (
          <span className="hidden w-[108px] shrink-0 lg:block" title={stage}>
            <span className="sr-only">{stage}</span>
            <span aria-hidden="true" className="flex gap-[3px]">
              {DESK_STEPS.map((name, index) => (
                <i key={name} className={`h-1 flex-1 rounded-full ${index < row.step.no ? "bg-brand" : "bg-line"}`} />
              ))}
            </span>
            <span aria-hidden="true" className="mt-1 block truncate text-[11px] font-semibold text-ink-muted">
              {DESK_STEPS[row.step.no - 1]}
            </span>
          </span>
        ) : null}
        {time ? <time dateTime={row.step.due!} className={`w-[62px] shrink-0 text-right text-xs font-bold tabular-nums ${row.late ? "text-red-600" : "text-ink-muted"}`}>{time}</time> : null}
      </Link>
      {/* The same place on every line, so the clocks and stages stay in columns. On a phone the call button is on the case. */}
      <span className="hidden w-9 shrink-0 sm:block pointer-coarse:w-10">
        {digits ? (
          <a href={`tel:${digits}`} aria-label={`Call ${row.name}`} title={row.phone ?? "Call"} className="c-icon grid">
            <CIcon name="phone" size={18} />
          </a>
        ) : null}
      </span>
      <span className="flex shrink-0 sm:min-w-[62px] justify-end">
      {actor.kind === "coordinator" && !row.ownerId ? (
        <form action={takeAction}>
          <input type="hidden" name="id" value={row.id} />
          <button className={`${btn.primary} ${btn.sm}`} aria-label={`Take ${row.name}`}>
            Take it
          </button>
        </form>
      ) : null}
      <Owner row={row} actor={actor} team={team} back={back} />
      </span>
    </li>
  );
}

/** The queue with its filters. `path` is the page it sits on; `who` narrows the owner's to one coordinator. */
export function Queue({ rows, actor, team, view, who, path, now }: { rows: QueueRow[]; actor: DeskActor; team: Member[]; view: QueueView; who?: string | null; path: string; now: number }) {
  const href = (next: QueueView, person: string | null | undefined = who) => {
    const query = new URLSearchParams({ ...(next !== "now" ? { q: next } : {}), ...(person ? { who: person } : {}) }).toString();
    return query ? `${path}?${query}` : path;
  };
  const mine = who ? rows.filter((row) => row.ownerId === who) : rows;
  const shown = mine.filter((row) => inQueueView(row, view));
  const views = QUEUE_VIEWS.map((id) => ({ id, count: mine.filter((row) => inQueueView(row, id)).length })).filter((item) => item.id !== "old" || item.count);
  return (
    <>
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
        {views.map(({ id, count }) => (
          <FChip key={id} label={VIEW[id].label} icon={VIEW[id].icon} href={href(id)} on={view === id} count={count} />
        ))}
        {actor.kind === "admin" && team.length ? (
          <span className="flex items-center gap-1 sm:ml-auto" role="group" aria-label="One coordinator's queue">
            {team.map((item) => {
              const load = rows.filter((row) => row.ownerId === item._id && inQueueView(row, "now")).length;
              return (
                <Link key={item._id} href={href(view, who === item._id ? null : item._id)} aria-current={who === item._id ? "true" : undefined} aria-label={`${item.name}, ${load} to do`} title={`${item.name}: ${load} to do`} className={`flex min-h-8 items-center gap-1 rounded-full pr-2 text-xs font-bold tabular-nums pointer-coarse:min-h-11 ${who === item._id ? "bg-brand-tint text-brand ring-1 ring-brand/30" : "text-ink-muted hover:bg-surface-muted"}`}>
                  <Av text={initialsOf(item.name)} size="sm" />
                  {load}
                </Link>
              );
            })}
          </span>
        ) : null}
      </div>
      {shown.length === 0 ? (
        <Empty>{VIEW[view].empty}</Empty>
      ) : (
        <ul>
          {shown.map((row) => (
            <QueueLine key={row.key} row={row} actor={actor} team={team} back={href(view)} now={now} />
          ))}
        </ul>
      )}
    </>
  );
}
