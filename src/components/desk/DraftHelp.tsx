import { CIcon } from "@/components/console/CIcon";
import { missingFor } from "@/lib/intake-flow";
import type { JourneyCase } from "@/lib/journey";
import { openDraftAction, remindAction } from "@/lib/queue-actions";
import { MAX_REMINDERS, reachedAt } from "@/lib/queue-rules";

/** An unfinished form: what is missing, the reminders, and opening the case with the patient on the phone. */
export function DraftHelp({ record, back }: { record: JourneyCase; back: string }) {
  const missing = record.intake && !record.intake.confirmedAt ? missingFor(record) : [];
  const spoke = Boolean(reachedAt(record.desk));
  const sent = record.desk?.reminders?.length ?? 0;
  const canRemind = Boolean(record.intake && record.consentAt && record.patient.email) && sent < MAX_REMINDERS;
  const hidden = (
    <>
      <input type="hidden" name="id" value={record._id} />
      <input type="hidden" name="back" value={back} />
    </>
  );
  return (
    <div className="mb-3 rounded-lg bg-saffron-tint px-3 py-2.5 text-[13px]">
      <p className="font-semibold text-ink">
        The patient stopped before finishing. {missing.length ? `Still missing: ${missing.join(", ")}.` : "Everything needed is here."} {spoke ? "" : "Call them, note the call, then open the case for them."}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <form action={openDraftAction}>
          {hidden}
          <button disabled={!spoke || missing.length > 0} className="btn btn-primary text-sm disabled:opacity-40">
            <CIcon name="check" size={16} />
            Open the case
          </button>
        </form>
        {canRemind ? (
          <form action={remindAction}>
            {hidden}
            <button className="btn btn-secondary text-sm">
              <CIcon name="mail" size={16} />
              Email a reminder
            </button>
          </form>
        ) : null}
        {sent ? <span className="text-xs text-ink-soft">{sent} of {MAX_REMINDERS} reminders sent</span> : null}
      </div>
    </div>
  );
}
