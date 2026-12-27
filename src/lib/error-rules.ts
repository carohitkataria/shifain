/**
 * How errors are grouped and when the owner is emailed. Pure; tested in
 * scripts/test/error-log.test.mts.
 */
import { createHash } from "node:crypto";

/** One email per kind of error at most this often; the console shows every occurrence. */
export const ALERT_EVERY_MS = 6 * 60 * 60 * 1000;
/** At most this many alert emails a day, whatever happens. */
export const ALERTS_PER_DAY = 20;

/** The path without its query string or long ids: queries can carry emails, codes or tokens. */
export function cleanPath(path: string | null | undefined): string {
  const bare = (path ?? "").split(/[?#]/)[0].slice(0, 200);
  return bare.replace(/\/[A-Za-z0-9_-]{24,}(?=\/|$)/g, "/:id") || "/";
}

/** The first line of a message, without numbers that change every time (ids, ports, timings). */
export function normaliseMessage(message: string): string {
  return (message.split("\n")[0] ?? "").slice(0, 300).replace(/\b[0-9a-f]{8,}\b/gi, "…").replace(/\d+/g, "#");
}

/** Errors with the same message at the same place are one group. */
export function errorSignature(message: string, where: string): string {
  return createHash("sha256").update(`${normaliseMessage(message)}|${where}`).digest("hex").slice(0, 20);
}

/** Whether this group may send an email now. */
export function shouldAlert(lastAlertAt: Date | string | null | undefined, now: Date, sentToday: number): boolean {
  if (sentToday >= ALERTS_PER_DAY) return false;
  if (!lastAlertAt) return true;
  return now.getTime() - new Date(lastAlertAt).getTime() >= ALERT_EVERY_MS;
}

/** A stack, trimmed to the lines from our own code, then capped. */
export function trimStack(stack: string | undefined): string | null {
  if (!stack) return null;
  const lines = stack.split("\n");
  const ours = lines.filter((line, index) => index === 0 || !/node_modules|node:internal/.test(line));
  return ours.slice(0, 15).join("\n").slice(0, 3000);
}
