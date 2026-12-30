import "server-only";
import { readOr } from "./db";
import { getSettings } from "./settings";
import { notifyOps } from "./mailer";
import { siteBase } from "./ops-links";
import { notifyPartner } from "./telegram-notify";
import type { PartnerUser } from "./partner-auth";

/** How soon a coordinator should pick up a case that needs a person. */
export const REPLY_TARGET_HOURS = 48;

/**
 * Tells the team a case needs a person now — the automatic plan failed, files
 * were not stored. By email to the ops address (Settings, or OPS_EMAIL), and on
 * Telegram to the case's own coordinator, or to every active coordinator while
 * the case has none. A coordinator's link opens their desk: the console's
 * address needs the owner's login, which they do not have. Nothing clinical
 * goes in the message: the reference, the reason, and where to open it.
 */
export async function alertTeam(reference: string, reason: string): Promise<void> {
  const base = siteBase();
  const link = `${base}/admin/cases?d=case&ref=${encodeURIComponent(reference)}`;
  const lines = [`Case ${reference} needs a coordinator.`, reason, `Please reply to the patient within ${REPLY_TARGET_HOURS} hours.`, "", `Open the case: ${link}`];
  const record = await readOr<{ care?: { coordinatorId?: string | null } } | null>(null, (db) =>
    db.collection<{ _id: string; care?: { coordinatorId?: string | null } }>("cases").findOne({ _id: reference }, { projection: { "care.coordinatorId": 1 } }),
  );
  const coordinatorId = record?.care?.coordinatorId ?? null;
  const open = coordinatorId ? `<a href="${base}/coordinator/${encodeURIComponent(reference)}">Open the case</a>` : `Nobody has this case yet. <a href="${base}/coordinator/${encodeURIComponent(reference)}">Open it to take it</a>`;
  const text = `⚠️ <b>Case ${reference} needs a coordinator</b>\n${escapeHtml(reason)}\nReply to the patient within ${REPLY_TARGET_HOURS} hours.\n${open}`;
  await alertTeamPlain(`Action needed: case ${reference}`, lines, text, coordinatorId);
}

/**
 * Something is wrong that no patient case shows (mail is failing, a fallback
 * was used). By email and on the coordinators' Telegram both, since the
 * problem may be the email itself. No patient details: what happened only.
 */
export async function alertTeamPlain(subject: string, lines: string[], telegramText?: string, onlyCoordinatorId?: string | null): Promise<void> {
  const settings = await getSettings();
  await notifyOps(settings.opsEmail || process.env.OPS_EMAIL?.trim() || null, subject, lines);
  const text = telegramText ?? `⚠️ <b>${escapeHtml(subject)}</b>\n${escapeHtml(lines.filter(Boolean).join("\n"))}`;

  await tellCoordinators(text, onlyCoordinatorId);
}

/** On Telegram, to one coordinator or to every active one. The text is HTML and never says who the patient is. */
export async function tellCoordinators(text: string, onlyId?: string | null): Promise<void> {
  const coordinators = await readOr<Pick<PartnerUser, "_id" | "telegramChatId">[]>([], (db) =>
    db
      .collection<PartnerUser>("partner_users")
      .find({ role: "coordinator", status: "active", telegramChatId: { $exists: true, $ne: null }, ...(onlyId ? { _id: onlyId } : {}) }, { projection: { telegramChatId: 1 } })
      .toArray(),
  );
  for (const coordinator of coordinators) {
    if (coordinator.telegramChatId) await notifyPartner({ telegramChatId: coordinator.telegramChatId, text }).catch(() => false);
  }
}

/** A new case nobody holds: every coordinator gets the link to take it. The first one there has it. */
export async function tellNewCase(reference: string, country: string): Promise<void> {
  await tellCoordinators(`🆕 <b>New case ${reference}</b>\n${escapeHtml(country)}\n<a href="${siteBase()}/coordinator/${encodeURIComponent(reference)}">See it and take it</a>`);
}

/** The owner gave a coordinator one or more cases. */
export async function tellAssigned(coordinatorId: string, references: string[]): Promise<void> {
  if (!references.length) return;
  const links = references.slice(0, 10).map((reference) => `<a href="${siteBase()}/coordinator/${encodeURIComponent(reference)}">${reference}</a>`);
  const rest = references.length - links.length;
  await tellCoordinators(`👤 <b>${references.length === 1 ? "A case was" : `${references.length} cases were`} given to you</b>\n${links.join("\n")}${rest > 0 ? `\nand ${rest} more` : ""}`, coordinatorId);
}

const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
