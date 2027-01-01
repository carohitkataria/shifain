/**
 * What a provider's failure means: how long to rest it, whether the owner has
 * to act, and what the AI health card says. Pure; tested in
 * scripts/test/ai-health.test.mts.
 */

/** credit and key need the owner (add credit, fix the key); quota passes by itself. */
export type FailureKind = "credit" | "key" | "quota";

const CREDIT =
  /credit balance|billing_error|prepayment credit|credits? (?:is|are|has been|have been) (?:depleted|exhausted|used up)|enforced_spend_limit|specified api usage limits|spend(?:ing)? (?:cap|limit)|billing (?:to be enabled|account|is disabled|is not|has not)/i;
const KEY = /api.?key (?:not valid|expired|not found)|invalid.{0,3}api.?key|api_key_invalid|authentication|permission.?denied/i;
const QUOTA = /quota|rate.?limit|resource.?exhausted|too many requests/i;

/** The HTTP status: both SDKs put it on the error, and in the text as "[402 …]" or "402 …". */
function statusOf(error: unknown, text: string): number {
  const status = typeof error === "object" && error !== null && "status" in error ? Number(error.status) : 0;
  if (status) return status;
  const written = /\[(\d{3})\b|^(\d{3})\b/.exec(text);
  return Number(written?.[1] ?? written?.[2] ?? 0);
}

/**
 * The kind of failure, or null for anything else (busy, slow, a bad answer).
 * Google words an ordinary rate limit as "check your plan and billing
 * details", so the word "billing" alone never means the credit is gone.
 */
export function failureKind(error: unknown): FailureKind | null {
  // An answer that was not JSON quotes the answer, which can say anything.
  if (error instanceof SyntaxError) return null;
  const text = String(error instanceof Error ? error.message : error);
  const status = statusOf(error, text);
  if (status === 402 || CREDIT.test(text)) return "credit";
  if (status === 401 || status === 403 || KEY.test(text)) return "key";
  if (status === 429 || QUOTA.test(text)) return "quota";
  return null;
}

const MINUTE = 60_000;

/**
 * How long to leave a provider alone after this failure; null to ask it again
 * at once. A rate limit lasts as long as the provider says (Google sends a
 * retry delay). Used-up credit is tried again every half hour, so adding
 * credit is enough and nothing has to be restarted.
 */
export function pauseDuration(error: unknown): number | null {
  const kind = failureKind(error);
  if (!kind) return null;
  if (kind === "key") return 60 * MINUTE;
  if (kind === "credit") return 30 * MINUTE;
  const text = String(error instanceof Error ? error.message : error);
  const seconds = Number(/retry in ([\d.]+)\s*s/i.exec(text)?.[1]) || Number(/"?retryDelay"?\s*:\s*"?(\d+)s/i.exec(text)?.[1]);
  if (!seconds) return /billing/i.test(text) ? 30 * MINUTE : MINUTE;
  return Math.min(60 * 60, Math.max(10, Math.ceil(seconds))) * 1000;
}

/** Providers sometimes quote the key they refuse; it must not reach a page or a log. */
export function withoutKeys(text: string): string {
  return [process.env.GEMINI_API_KEY, process.env.ANTHROPIC_API_KEY]
    .map((key) => key?.trim())
    .reduce<string>((clean, key) => (key && key.length >= 8 ? clean.replaceAll(key, "[key]") : clean), text);
}

/** A failure as the console shows it: no key, and nothing of an answer that could not be read. */
export function errorText(error: unknown): string {
  if (error instanceof SyntaxError) return "The answer was not valid JSON.";
  return withoutKeys(String(error instanceof Error ? error.message : error)).slice(0, 300);
}

export type HealthState = "off" | "credit" | "key" | "paused" | "errors" | "working" | "unused";

/** The one word for a provider on the AI health card. */
export function healthState(item: {
  configured: boolean;
  pausedUntil: string | null;
  lastOkAt: string | null;
  lastErrorAt: string | null;
  lastErrorKind: FailureKind | null;
}): HealthState {
  if (!item.configured) return "off";
  const failing = Boolean(item.lastErrorAt && (!item.lastOkAt || item.lastErrorAt > item.lastOkAt));
  if (failing && (item.lastErrorKind === "credit" || item.lastErrorKind === "key")) return item.lastErrorKind;
  if (item.pausedUntil) return "paused";
  if (failing) return "errors";
  return item.lastOkAt ? "working" : "unused";
}
