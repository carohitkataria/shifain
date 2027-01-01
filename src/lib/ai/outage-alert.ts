import "server-only";
import { getDb, isDatabaseConfigured } from "../db";
import { isMailConfigured, notifyOps } from "../mailer";
import { siteBase } from "../ops-links";
import { getSettings } from "../settings";

/**
 * One email to the owner when a provider stops for credit, billing or a
 * refused key, and no more until it has answered again. Kept in the database,
 * so a restart or a second server repeats nothing. The email is fixed text:
 * neither the provider's own words nor anything about a patient goes in it.
 */

type OutageProvider = "gemini" | "claude";
type OutageKind = "credit" | "key";
type Outage = { _id: OutageProvider; open: boolean; kind: OutageKind; since: Date; lastAlertAt: Date | null; endedAt?: Date };

/** A provider that works and fails by turns is not a new outage each time. */
const ALERT_GAP_MS = 60 * 60_000;

const NAME = { gemini: "Google Gemini", claude: "Claude (Anthropic)" } as const;
const WHERE = { gemini: "Google AI Studio", claude: "the Claude Console" } as const;

const outages = async () => (await getDb()).collection<Outage>("ai_outages");

/** Emails the owner unless this outage was already reported. True when an email went out. */
export async function reportOutage(provider: OutageProvider, kind: OutageKind, now = new Date()): Promise<boolean> {
  if (!isDatabaseConfigured() || !isMailConfigured()) return false;
  const to = (await getSettings()).opsEmail || process.env.OPS_EMAIL?.trim() || process.env.ALERT_EMAIL?.trim() || null;
  if (!to) return false;

  // Claimed first, so two requests or two servers never both send it.
  const rows = await outages();
  try {
    const claimed = await rows.updateOne(
      { _id: provider, open: { $ne: true }, $or: [{ lastAlertAt: null }, { lastAlertAt: { $lte: new Date(now.getTime() - ALERT_GAP_MS) } }] },
      { $set: { open: true, kind, since: now, lastAlertAt: now } },
      { upsert: true },
    );
    if (!claimed.modifiedCount && !claimed.upsertedCount) return false;
  } catch (error) {
    // The row exists but is already reported: the upsert found its place taken.
    if ((error as { code?: unknown }).code === 11000) return false;
    throw error;
  }

  const sent = await notifyOps(to, kind === "credit" ? `${NAME[provider]} is out of credit` : `${NAME[provider]} refuses our key`, [
    kind === "credit"
      ? `${NAME[provider]} has stopped answering the website: its credit is used up, or there is a billing problem.`
      : `${NAME[provider]} has stopped answering the website: the API key is invalid, expired or not allowed.`,
    "Until this is fixed, uploaded reports may be kept without being read, and the chat and plans may fall back to a person.",
    "",
    kind === "credit"
      ? `Add credit in ${WHERE[provider]}. The website tries again every 30 minutes by itself.`
      : `Check the key in ${WHERE[provider]}. A new key needs the server's settings changed and a restart.`,
    "",
    `AI health: ${siteBase()}/admin/assistant`,
    "",
    "You get this email once per outage.",
  ]);
  // Nobody was told: let the next failure try again.
  if (!sent) await rows.updateOne({ _id: provider, lastAlertAt: now }, { $set: { open: false, lastAlertAt: null } });
  return sent;
}

/** The provider answered: the next time it stops is a new outage. */
export async function closeOutage(provider: OutageProvider, now = new Date()): Promise<void> {
  if (!isDatabaseConfigured()) return;
  await (await outages()).updateOne({ _id: provider, open: true }, { $set: { open: false, endedAt: now } });
}
