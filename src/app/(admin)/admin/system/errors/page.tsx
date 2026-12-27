import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { Card, NotConfigured, Warn } from "@/components/admin/Panel";
import { isAuthenticated } from "@/lib/auth";
import { isDatabaseConfigured } from "@/lib/db";
import { recentErrors } from "@/lib/error-log";
import { isMailConfigured } from "@/lib/mailer";
import { getSettings } from "@/lib/settings";
import { clearErrorAction } from "./actions";

export const dynamic = "force-dynamic";

const when = (value: Date) => new Date(value).toISOString().slice(0, 16).replace("T", " ") + " UTC";

/**
 * Settings → Errors: every kind of error the server or a visitor's browser
 * hit in the last 90 days, grouped, newest first, with how often. "Dealt
 * with" clears a group until it happens again.
 */
export default async function ErrorsPage() {
  if (!(await isAuthenticated())) redirect("/admin/login");
  const configured = isDatabaseConfigured();
  const [errors, settings] = await Promise.all([configured ? recentErrors(100).catch(() => []) : [], getSettings()]);
  const alertTo = settings.opsEmail || process.env.ALERT_EMAIL || null;

  return (
    <AdminShell title="Errors">
      {!configured && <NotConfigured />}
      {!alertTo || !isMailConfigured() ? (
        <Warn>
          Error emails are off: {isMailConfigured() ? "set an operations email under Settings → Site settings." : "the mailer (RESEND_API_KEY) is not set up."} Errors are still listed here.
        </Warn>
      ) : (
        <p className="mb-4 text-sm text-ink-soft">
          A new kind of error emails <b>{alertTo}</b>, and again if it is still happening six hours later; at most 20 emails a day.
        </p>
      )}
      <Card title={errors.length ? `${errors.length} kind${errors.length === 1 ? "" : "s"} of error` : "No errors"} hint="Server errors and pages that crashed in a visitor's browser, from the last 90 days. Nothing from the request is kept beyond its path.">
        {errors.length === 0 ? (
          <p className="text-sm text-ink-soft">Nothing has gone wrong that the site noticed. New errors appear here within seconds.</p>
        ) : (
          <ul className="divide-y divide-line">
            {errors.map((entry) => (
              <li key={entry._id} className="py-3">
                <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${entry.source === "browser" ? "bg-sky-100 text-sky-800" : "bg-red-100 text-red-800"}`}>{entry.source}</span>
                  <span className="min-w-0 flex-1 basis-64 font-semibold text-ink [overflow-wrap:anywhere]">{entry.message}</span>
                  <span className="shrink-0 text-sm font-bold text-ink">×{entry.count}</span>
                </div>
                <p className="mt-1 text-xs text-ink-muted [overflow-wrap:anywhere]">
                  {entry.where} · last {when(entry.lastAt)} · first {when(entry.firstAt)}
                  {entry.digest ? ` · digest ${entry.digest}` : ""}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  {entry.stack ? (
                    <details className="min-w-0 flex-1">
                      <summary className="cursor-pointer text-xs font-bold text-brand">Stack</summary>
                      <pre className="mt-1 overflow-x-auto rounded-lg bg-surface-muted p-2 text-[11px] leading-snug text-ink-soft">{entry.stack}</pre>
                    </details>
                  ) : null}
                  <form action={clearErrorAction}>
                    <input type="hidden" name="id" value={entry._id} />
                    <button className="text-xs font-bold text-ink-muted hover:text-ink">Dealt with</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </AdminShell>
  );
}
