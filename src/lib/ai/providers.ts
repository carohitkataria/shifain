import "server-only";
import { errorText, failureKind, pauseDuration, type FailureKind } from "./failure-rules";
import { closeOutage, reportOutage } from "./outage-alert";

/**
 * Which AI provider answers, shared by the chat, the Telegram bot and the
 * treatment planner: Gemini's model is discovered rather than hardcoded, and
 * a provider out of quota or credit is rested and then used again by itself.
 */

// ---------------------------------------------------------------- state

export type Provider = "gemini" | "claude";
export { pauseDuration };

/**
 * What the console shows under AI assistant → AI health: the last answer and
 * the last failure from each provider. Kept in memory (one server process),
 * which is enough to see "Gemini has been overloaded since 16:00".
 */
export type ProviderHealth = {
  lastOkAt: string | null;
  lastOkModel: string | null;
  lastErrorAt: string | null;
  lastError: string | null;
  lastErrorModel: string | null;
  lastErrorKind: FailureKind | null;
};

const unused = (): ProviderHealth => ({ lastOkAt: null, lastOkModel: null, lastErrorAt: null, lastError: null, lastErrorModel: null, lastErrorKind: null });

/**
 * A production build puts a copy of this module in the route handlers' bundle
 * and others in the pages' bundles. Module variables would give each copy its
 * own state: uploads failed in one while the console read another and showed
 * "Not used yet". So everything remembered lives once, on globalThis, as the
 * database connection does (db.ts).
 */
type AiState = {
  pausedUntil: Record<Provider, number>;
  health: Record<Provider, ProviderHealth>;
  /** A model Google just called overloaded is left alone for three minutes, so the next patient doesn't wait on it too. */
  busyUntil: Map<string, number>;
  /** A model Google answered 404 for while this server runs: not tried again, even when pinned. */
  missingModels: Set<string>;
  warnedPins: Set<string>;
  geminiModelCache: { models: string[]; at: number } | null;
  /** Whether this process knows the provider has no reported outage open; unknown after a restart. */
  outageClosed: Record<Provider, boolean>;
  /** Alert work runs one piece at a time, so "failed" then "answered" is stored in that order. */
  alerts: Promise<void>;
};

const globalForAi = globalThis as typeof globalThis & { __shifainAi?: AiState };
const state = (globalForAi.__shifainAi ??= {
  pausedUntil: { gemini: 0, claude: 0 },
  health: { gemini: unused(), claude: unused() },
  busyUntil: new Map(),
  missingModels: new Set(),
  warnedPins: new Set(),
  geminiModelCache: null,
  outageClosed: { gemini: false, claude: false },
  alerts: Promise.resolve(),
});
const { pausedUntil, health, busyUntil, missingModels, warnedPins } = state;

// ---------------------------------------------------------------- pauses

/**
 * When a provider says its quota or credit is used up, stop asking it for a
 * while (pauseDuration), then use it again automatically. Meanwhile the next
 * provider, or the scripted intake, answers.
 */
export function noteFailure(provider: Provider, error: unknown): void {
  const ms = pauseDuration(error);
  if (ms) {
    pausedUntil[provider] = Date.now() + ms;
    console.error(`[shifain] ${provider} paused for ${Math.round(ms / 1000)}s (quota, credit or key); resumes automatically`);
  }
}

export function available(provider: Provider): boolean {
  const key = provider === "gemini" ? process.env.GEMINI_API_KEY : process.env.ANTHROPIC_API_KEY;
  return Boolean(key) && Date.now() >= pausedUntil[provider];
}

// ---------------------------------------------------------------- health

/** Never holds up an answer, and never fails one. */
function inBackground(work: () => Promise<unknown>): void {
  state.alerts = state.alerts.then(work).then(
    () => undefined,
    (error) => console.error("[shifain] could not record an AI outage:", error),
  );
}

/** Resolves once the alerts asked for so far are done; for tests. */
export const alertsSettled = (): Promise<void> => state.alerts;

export function noteSuccess(provider: Provider, model: string): void {
  health[provider].lastOkAt = new Date().toISOString();
  health[provider].lastOkModel = model;
  if (state.outageClosed[provider]) return;
  state.outageClosed[provider] = true;
  inBackground(() =>
    closeOutage(provider).catch((error) => {
      state.outageClosed[provider] = false; // the next answer tries again
      throw error;
    }),
  );
}

export function noteError(provider: Provider, model: string | null, error: unknown): void {
  const kind = failureKind(error);
  health[provider] = { ...health[provider], lastErrorAt: new Date().toISOString(), lastErrorModel: model, lastError: errorText(error), lastErrorKind: kind };
  if (kind !== "credit" && kind !== "key") return;
  state.outageClosed[provider] = false;
  inBackground(() => reportOutage(provider, kind));
}

export function providerHealth() {
  const now = Date.now();
  const chatPinned = usablePin(process.env.GEMINI_CHAT_MODEL);
  const chatOrder = state.geminiModelCache ? orderFor(state.geminiModelCache.models, "chat") : [];
  return {
    gemini: {
      configured: Boolean(process.env.GEMINI_API_KEY),
      pausedUntil: pausedUntil.gemini > now ? new Date(pausedUntil.gemini).toISOString() : null,
      models: state.geminiModelCache?.models ?? [],
      /** GEMINI_CHAT_MODEL: always tried first for chat (null when unset or retired). */
      chatPinned,
      /** A pin set to a retired model, which is being ignored: remove it from the settings. */
      retiredPin: [process.env.GEMINI_CHAT_MODEL, process.env.GEMINI_MODEL, process.env.GEMINI_PLAN_MODEL]
        .map((pin) => pin?.trim())
        .find((pin): pin is string => Boolean(pin) && isRetiredGeminiModel(pin!)) ?? null,
      retired: RETIRED_GEMINI_MODELS,
      chatOrder: chatPinned ? [chatPinned, ...chatOrder.filter((model) => model !== chatPinned)] : chatOrder,
      busy: [...busyUntil.entries()].filter(([, until]) => until > now).map(([model]) => model),
      ...health.gemini,
    },
    claude: {
      configured: Boolean(process.env.ANTHROPIC_API_KEY),
      pausedUntil: pausedUntil.claude > now ? new Date(pausedUntil.claude).toISOString() : null,
      ...health.claude,
    },
  };
}

// ---------------------------------------------------------------- Gemini model choice

/**
 * Google retires Gemini model names on its own schedule, so the model is not
 * hardcoded: the key's own model list is read every six hours and ordered
 * for the job.
 *
 * - chat: the "lite" models first. They are the cheapest, the fastest and
 *   have the most free capacity, which is what a patient waiting on a reply
 *   needs. GEMINI_CHAT_MODEL pins one.
 * - plan: the full models first, for quality. GEMINI_MODEL / GEMINI_PLAN_MODEL pin one.
 *
 * Brand-new and preview models are skipped while stable ones exist: they are
 * the ones Google most often reports as overloaded.
 */
/**
 * DO NOT USE these Gemini models. Google has retired them: a request to one
 * answers 404 straight away, so a patient's chat or plan used to fail on it
 * (gemini-2.5-flash was pinned in GEMINI_CHAT_MODEL until December 2026).
 * Every Gemini model before the 3 family is treated as retired too. A pin in
 * GEMINI_CHAT_MODEL, GEMINI_MODEL or GEMINI_PLAN_MODEL that names one is
 * ignored (with a warning in the log), and they are never taken from Google's
 * model list. Add a name here when Google retires another one.
 */
export const RETIRED_GEMINI_MODELS: readonly string[] = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.5-pro", "gemini-2.0-flash", "gemini-2.0-flash-lite", "gemini-1.5-flash", "gemini-1.5-pro"];

export function isRetiredGeminiModel(name: string): boolean {
  const model = name.trim().replace(/^models\//, "").toLowerCase();
  if (RETIRED_GEMINI_MODELS.some((retired) => model === retired || model.startsWith(`${retired}-`))) return true;
  const major = /^gemini-(\d+(?:\.\d+)?)/.exec(model)?.[1];
  return major !== undefined && Number(major) < 3;
}

/** The pin to use, or null when it names a retired or missing model. */
export function usablePin(pin: string | null | undefined): string | null {
  const model = pin?.trim();
  if (!model) return null;
  if (isRetiredGeminiModel(model) || missingModels.has(model)) {
    if (!warnedPins.has(model)) {
      warnedPins.add(model);
      console.error(`[shifain] Gemini model ${model} is retired or no longer available; ignoring the pin and choosing a current model. Remove it from the settings.`);
    }
    return null;
  }
  return model;
}

const pinFor = (tier: GeminiTier, preferred?: string) =>
  usablePin(preferred) ?? usablePin(tier === "chat" ? process.env.GEMINI_CHAT_MODEL : process.env.GEMINI_MODEL);

export type GeminiTier = "chat" | "plan";

const GEMINI_LIST_URL = "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000";
const MODEL_LIST_TTL = 6 * 60 * 60 * 1000;

type GeminiModelInfo = { name: string; supportedGenerationMethods?: string[] };

const SPECIALISED = /(image|tts|audio|live|embed|vision|robotics|computer|native|aqa|learnlm|gemma)/;
const UNSTABLE = /(exp|preview|thinking)/;

/** The usable Flash-family models a key can call, stable ones only when there are any. */
export function rankGeminiModels(models: GeminiModelInfo[]): string[] {
  const usable = models
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m) => m.name.replace(/^models\//, ""))
    .filter((name) => name.includes("flash") && !SPECIALISED.test(name) && !isRetiredGeminiModel(name));
  const stable = usable.filter((name) => !UNSTABLE.test(name));
  const pool = [...new Set(stable.length > 0 ? stable : usable)];
  return orderFor(pool, "plan").slice(0, 10);
}

const version = (name: string) => Number(/gemini-(\d+(?:\.\d+)?)/.exec(name)?.[1] ?? 0);

/** Orders models for a job; see GeminiTier. */
export function orderFor(models: string[], tier: GeminiTier): string[] {
  const lite = (name: string) => name.includes("lite");
  const score = (name: string) => {
    const latest = name.endsWith("-latest") ? 0.5 : 0; // an alias for the newest, so slightly behind a pinned version for chat
    const dated = /-\d{3}$/.test(name) ? -0.1 : 0;
    if (tier === "chat") return (lite(name) ? 1000 : 0) + version(name) - latest + dated;
    return (lite(name) ? 0 : 1000) + version(name) + (name === "gemini-flash-latest" ? 100 : 0) + dated;
  };
  return [...models].sort((a, b) => score(b) - score(a));
}

/**
 * The models to try, in order. A pinned model always goes first, even while
 * resting after a busy spell — pinning means "this one". The others skip
 * models resting for three minutes; if every one is resting, try the first
 * anyway rather than not at all.
 */
export function pickCandidates(
  all: string[],
  opts: { pinned: string | null; busyUntil: Map<string, number>; now: number; attempts: number },
): string[] {
  const rest = all.filter((model) => model !== opts.pinned);
  const ready = rest.filter((model) => (opts.busyUntil.get(model) ?? 0) <= opts.now);
  const others = ready.length > 0 || opts.pinned ? ready : rest;
  return [...(opts.pinned ? [opts.pinned] : []), ...others].slice(0, opts.attempts);
}

async function geminiModels(tier: GeminiTier, preferred?: string): Promise<string[]> {
  const pinned = pinFor(tier, preferred);
  if (!state.geminiModelCache || Date.now() - state.geminiModelCache.at > MODEL_LIST_TTL) {
    let models: string[] = [];
    try {
      const res = await fetch(GEMINI_LIST_URL.replace("https://generativelanguage.googleapis.com", geminiBaseUrl()), {
        headers: { "x-goog-api-key": process.env.GEMINI_API_KEY! },
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const json = (await res.json()) as { models?: GeminiModelInfo[] };
        models = rankGeminiModels(json.models ?? []);
      } else {
        console.error("[shifain] could not list Gemini models:", res.status);
      }
    } catch (error) {
      console.error("[shifain] could not list Gemini models:", error);
    }
    // A failed listing is retried in five minutes rather than trusted for six hours.
    state.geminiModelCache = {
      models: models.length > 0 ? models : ["gemini-flash-lite-latest", "gemini-flash-latest"],
      at: models.length > 0 ? Date.now() : Date.now() - MODEL_LIST_TTL + 5 * 60 * 1000,
    };
  }
  const list = orderFor(state.geminiModelCache.models.filter((m) => !missingModels.has(m)), tier);
  return pinned ? [pinned, ...list.filter((m) => m !== pinned)] : list;
}

/** Overridable for tests and proxies; Google's own endpoint otherwise. */
export function geminiBaseUrl(): string {
  return process.env.GEMINI_BASE_URL?.trim() || "https://generativelanguage.googleapis.com";
}

const isModelMissing = (error: unknown) => /\b404\b|not found|no longer available/i.test(String(error));
/** Google's overload is per model, so a busy model is a reason to try the next one too. */
const isModelBusy = (error: unknown) =>
  /\b503\b|\b500\b|\b502\b|\b504\b|overloaded|high demand|unavailable|timed? ?out|abort|fetch failed/i.test(String(error));

const BUSY_REST = 180_000;

type GeminiOptions = {
  preferred?: string;
  tier?: GeminiTier;
  /** How many models to try before giving up; a patient should not wait on four. */
  attempts?: number;
  /** Per-attempt limit, passed to the request. */
  timeoutMs?: number;
  /** Total time across every model tried, so a patient's wait has an upper bound. */
  budgetMs?: number;
};

/**
 * Runs a Gemini call on the best model for the job, moving to the next model
 * when one is overloaded, missing or too slow — up to `attempts` models.
 */
export async function withGeminiModel<T>(
  run: (model: string, timeoutMs: number) => Promise<T>,
  options: GeminiOptions | string = {},
): Promise<T> {
  const opts: GeminiOptions = typeof options === "string" ? { preferred: options } : options;
  const tier = opts.tier ?? "plan";
  const timeoutMs = opts.timeoutMs ?? (tier === "chat" ? 9000 : 90_000);
  // A plan is worth more tries than a chat reply: the newest models are the ones
  // Google most often calls overloaded, and the plan list starts with them.
  const attempts = opts.attempts ?? (tier === "chat" ? 2 : 6);
  const budgetMs = opts.budgetMs ?? (tier === "chat" ? timeoutMs * attempts : 150_000);
  const now = Date.now();
  const deadline = now + budgetMs;
  const all = await geminiModels(tier, opts.preferred);
  const pinned = pinFor(tier, opts.preferred);
  // Every model is a candidate; only a model that was actually tried counts as an
  // attempt. A retired model name (Google answers 404 at once) used to use up the
  // only attempt a report reading had, so nothing was ever read.
  const candidates = pickCandidates(all, { pinned, busyUntil, now, attempts: all.length + 1 });

  let lastError: unknown = new Error("No Gemini model available.");
  let tried = 0;
  for (const model of candidates) {
    if (tried >= attempts) break;
    const remaining = deadline - Date.now();
    if (remaining < 3000) break;
    try {
      const result = await run(model, Math.min(timeoutMs, remaining));
      busyUntil.delete(model);
      noteSuccess("gemini", model);
      return result;
    } catch (error) {
      lastError = error;
      noteError("gemini", model, error);
      // No other model helps when the account or the key is refused.
      const kind = failureKind(error);
      if (kind === "credit" || kind === "key") throw error;
      if (isModelBusy(error)) {
        tried += 1;
        busyUntil.set(model, Date.now() + BUSY_REST);
        console.error(`[shifain] Gemini model ${model} is busy or slow, trying the next one`);
        continue;
      }
      if (!isModelMissing(error)) throw error;
      console.error(`[shifain] Gemini model ${model} unavailable (retired?), trying the next one`);
      missingModels.add(model);
      state.geminiModelCache = state.geminiModelCache && {
        ...state.geminiModelCache,
        models: state.geminiModelCache.models.filter((m) => m !== model),
      };
    }
  }
  throw lastError;
}
