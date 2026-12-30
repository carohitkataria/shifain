import Link from "next/link";
import { redirect } from "next/navigation";
import { CIcon } from "@/components/console/CIcon";
import { Av, Box, Empty, FChip, NoticeRow, Pill, initialsOf, type Tone } from "@/components/console/ui";
import { deskActor } from "@/lib/desk";
import { coordinatorDesk, noticesFor, type DeskRow } from "@/lib/desk-notices";
import { STATUS_LABEL, isHere } from "@/lib/console";
import { CoordinatorShell, VIEWS, inView, viewHref, type ViewId } from "./CoordinatorShell";

export const dynamic = "force-dynamic";

const STATUS_TONE: Record<string, Tone> = { draft: "amber", new: "brand", planning: "sky", planned: "teal", "plan-failed": "red", confirmed: "green", closed: "grey" };
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const icon = "grid h-8 w-8 shrink-0 place-items-center rounded-[9px] text-ink-muted hover:bg-brand-tint hover:text-brand pointer-coarse:h-11 pointer-coarse:w-10";

/** One patient on one line: who, where they stand, what waits, and the ways to reach them. */
function Patient({ row }: { row: DeskRow }) {
  const { record, arrival, notices, unread } = row;
  const digits = record.patient.phone.replace(/[^\d+]/g, "");
  const top = notices[0];
  return (
    <li className="flex items-center gap-1 border-b border-surface-muted py-1 last:border-b-0">
      <Link href={`/coordinator/${record._id}`} className="group flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-1.5">
        <Av text={initialsOf(record.patient.name)} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <b className="truncate text-[13.5px] font-bold text-ink group-hover:text-brand">{record.patient.name}</b>
            <Pill tone={STATUS_TONE[record.status]}>{isHere(record) ? "In India" : STATUS_LABEL[record.status]}</Pill>
          </span>
          <span className="block truncate text-xs text-ink-muted">
            {record.patient.country} · {record.statedNeed || "Need not known yet"}
          </span>
        </span>
        <span className="hidden w-56 min-w-0 truncate text-xs font-semibold text-ink-soft lg:block">{top ? top.title : "Nothing waiting"}</span>
        <span className="hidden w-24 shrink-0 items-center gap-1 text-xs text-ink-muted sm:flex" title="Arrival">
          <CIcon name="plane" size={14} />
          {arrival ? day(arrival) : "Not booked"}
        </span>
      </Link>
      <Link href={`/coordinator/${record._id}#messages`} aria-label={`Messages with ${record.patient.name}${unread ? `, ${unread} waiting` : ""}`} title="Messages" className={icon}>
        <span className="relative">
          <CIcon name="msg" size={18} />
          {unread ? <span className="c-dot">{unread}</span> : null}
        </span>
      </Link>
      {digits ? (
        <>
          <a href={`https://wa.me/${digits.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${record.patient.name}`} title="WhatsApp" className={`${icon} hidden sm:grid`}>
            <CIcon name="wa" size={18} />
          </a>
          <a href={`tel:${digits}`} aria-label={`Call ${record.patient.name}`} title={record.patient.phone} className={icon}>
            <CIcon name="phone" size={18} />
          </a>
        </>
      ) : null}
    </li>
  );
}

/** A coordinator's day: what waits on them first, then their patients. */
export default async function CoordinatorHome({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const actor = await deskActor();
  if (!actor || actor.kind !== "coordinator") redirect("/admin/login");
  const wanted = (await searchParams).view;
  const view = (VIEWS.find((item) => item.id === wanted)?.id ?? "today") as ViewId;
  const [rows, notices] = await Promise.all([coordinatorDesk(actor.user._id), noticesFor(actor)]);
  const shown = rows.filter((row) => inView(row, view)).sort((a, b) => b.notices.length - a.notices.length || (a.arrival ?? "9").localeCompare(b.arrival ?? "9"));
  const title = VIEWS.find((item) => item.id === view)!.label;

  return (
    <CoordinatorShell title={title} view={view}>
      {view === "today" ? (
        <Box className="mb-3" title="Needs you now" right={<Pill tone={notices.length ? "red" : "green"}>{notices.length}</Pill>}>
          {notices.length === 0 ? <Empty>Nothing is waiting on you.</Empty> : null}
          <div className="grid gap-x-6 xl:grid-cols-2">
            {notices.map((notice) => (
              <NoticeRow key={notice.key} notice={notice} url="/coordinator" />
            ))}
          </div>
        </Box>
      ) : null}
      <Box
        title={view === "today" ? "My patients" : `${title} · ${shown.length}`}
        right={
          <span className="flex gap-1.5 md:hidden">
            <FChip label="Closed" icon="check" href={view === "closed" ? viewHref("today") : viewHref("closed")} on={view === "closed"} />
          </span>
        }
      >
        {shown.length === 0 ? (
          <Empty>{rows.length === 0 ? "No patients are assigned to you yet. The owner assigns them, and each new one shows here and on the bell." : "No patients here."}</Empty>
        ) : (
          <ul>
            {shown.map((row) => (
              <Patient key={row.record._id} row={row} />
            ))}
          </ul>
        )}
      </Box>
    </CoordinatorShell>
  );
}
