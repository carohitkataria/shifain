import Link from "next/link";
import { CalendarClock, ChevronRight, FileSignature, MessageSquareReply, Stethoscope, UserRoundCheck, CalendarCheck } from "lucide-react";
import type { Task, TaskKind } from "@/lib/hospital-work-rules";
import type { Scope } from "@/lib/hospital-work";
import { dueWords } from "./ui";

const ICON: Record<TaskKind, typeof Stethoscope> = {
  reply: MessageSquareReply,
  "reply-again": MessageSquareReply,
  "visa-letter": FileSignature,
  "assign-doctor": UserRoundCheck,
  "set-dates": CalendarClock,
  "confirm-visit": CalendarCheck,
};

/** Where a task is done: the case for most, the schedule for a visit. */
function hrefFor(task: Task, base: string): string {
  if (task.kind === "confirm-visit") return `${base}/schedule`;
  const anchor = { reply: "reply", "reply-again": "reply", "visa-letter": "visa", "assign-doctor": "doctor", "set-dates": "dates" }[task.kind];
  return task.reference ? `${base}/cases/${encodeURIComponent(task.reference)}#${anchor}` : `${base}/cases`;
}

export function TaskList({ tasks, base, scope, showBranch, now }: { tasks: Task[]; base: string; scope: Scope; showBranch: boolean; now: number }) {
  return (
    <ul className="divide-y divide-line">
      {tasks.map((task) => {
        const Icon = ICON[task.kind];
        const due = dueWords(task.due, now);
        const branch = showBranch ? scope.hospitals.find((item) => item._id === task.hospitalId)?.name : null;
        return (
          <li key={task.id}>
            <Link href={hrefFor(task, base)} className="group -mx-2 flex min-h-14 items-center gap-3 rounded-xl px-2 py-3 transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
              <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-brand-tint text-brand-deep">
                <Icon aria-hidden="true" className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-ink">{task.title}</span>
                <span className="block truncate text-sm text-ink-soft">{[task.reference ? `Case ${task.reference}` : null, task.detail, branch].filter(Boolean).join(" · ")}</span>
              </span>
              {due ? <span className={`hidden flex-none text-xs font-bold sm:block ${due.late ? "text-red-700" : "text-ink-muted"}`}>{due.text}</span> : null}
              <ChevronRight aria-hidden="true" className="h-5 w-5 flex-none text-ink-muted group-hover:text-brand" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
