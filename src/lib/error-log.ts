import "server-only";
import { getDb, isDatabaseConfigured } from "./db";
import { isMailConfigured, send } from "./mailer";
import { getSettings } from "./settings";
import { ALERT_EVERY_MS, cleanPath, errorSignature, shouldAlert, trimStack } from "./error-rules";

/**
 * Every server error (and the browser errors pages report) lands here: one
 * row per kind of error in `error_log`, with how often and when it last
 * happened, shown under Settings → Errors. The owner gets an email the first
 * time a kind of error appears, and again if it is still happening hours
 * later, never a flood. Nothing from the request is kept except its path
 * without the query string: no headers, bodies, cookies or patient data.
 */

export type ErrorEntry = {
  _id: string;
  message: string;
  where: string;
  path: string;
  source: "server" | "browser";
  kind: string | null;
  stack: string | null;
  digest: string | null;
  count: number;
  firstAt: Date;
  lastAt: Date;
  lastAlertAt: Date | null;
};

const KEEP_DAYS = 90;
let alertDay = "";
let alertsToday = 0;

export async function recordError(input: { error: unknown; path?: string | null; where?: string | null; source?: "server" | "browser"; kind?: string | null }): Promise<void> {
  try {
    const error = input.error;
    const message = (error instanceof Error ? error.message : typeof error === "string" ? error : JSON.stringify(error ?? null)) || "Unknown error";
    const digest = typeof error === "object" && error !== null && "digest" in error ? String((error as { digest: unknown }).digest).slice(0, 40) : null;
    const path = cleanPath(input.path);
    const where = (input.where || path).slice(0, 200);
    const source = input.source ?? "server";
    const _id = errorSignature(message, `${source}:${where}`);
    if (!isDatabaseConfigured()) return;

    const now = new Date();
    const errors = (await getDb()).collection<ErrorEntry>("error_log");
    const before = await errors.findOneAndUpdate(
      { _id },
      {
        $set: { message: message.slice(0, 1000), where, path, source, kind: input.kind ?? null, stack: trimStack(error instanceof Error ? error.stack : undefined), digest, lastAt: now },
        $inc: { count: 1 },
        $setOnInsert: { firstAt: now, lastAlertAt: null },
      },
      { upsert: true, returnDocument: "before" },
    );
    await errors.createIndex({ lastAt: 1 }, { expireAfterSeconds: KEEP_DAYS * 86_400, name: "lastAt_ttl" }).catch(() => undefined);

    const day = now.toISOString().slice(0, 10);
    if (day !== alertDay) {
      alertDay = day;
      alertsToday = 0;
    }
    if (!shouldAlert(before?.lastAlertAt, now, alertsToday) || !isMailConfigured()) return;
    const to = (await getSettings()).opsEmail || process.env.ALERT_EMAIL || null;
    if (!to) return;
    // Claim the alert first, so two servers or two requests never both send it.
    const claimed = await errors.updateOne(
      { _id, $or: [{ lastAlertAt: null }, { lastAlertAt: { $lte: new Date(now.getTime() - ALERT_EVERY_MS) } }] },
      { $set: { lastAlertAt: now } },
    );
    if (!claimed.modifiedCount) return;
    alertsToday += 1;
    const seen = (before?.count ?? 0) + 1;
    await send(
      to,
      `Shifain error: ${message.split("\n")[0].slice(0, 80)}`,
      [
        `${source === "browser" ? "A visitor's browser" : "The server"} hit an error${seen > 1 ? ` (seen ${seen} times so far)` : " for the first time"}.`,
        "",
        `Where: ${where}`,
        `Message: ${message.slice(0, 500)}`,
        digest ? `Digest: ${digest}` : "",
        "",
        "All errors: https://shifain.com/admin/system/errors",
        "You get at most one email for this error every 6 hours.",
      ]
        .filter((line) => line !== null)
        .join("\n"),
    );
  } catch (failure) {
    // The error log must never cause an error of its own.
    process.stderr.write(`[shifain] could not record an error: ${String(failure)}\n`);
  }
}

/** The latest kinds of error, most recent first, for the console. */
export async function recentErrors(limit = 100): Promise<ErrorEntry[]> {
  if (!isDatabaseConfigured()) return [];
  return (await getDb()).collection<ErrorEntry>("error_log").find({}).sort({ lastAt: -1 }).limit(limit).toArray();
}

/** Marks a kind of error as dealt with: it disappears until it happens again. */
export async function clearError(id: string): Promise<void> {
  await (await getDb()).collection<ErrorEntry>("error_log").deleteOne({ _id: id });
}
