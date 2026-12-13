/**
 * Links into the console for the team's notification emails.
 *
 * A website chat is stored under the patient's browser session key, which
 * also lets anyone holding it carry on that chat. Email is not a secure
 * channel, so the key never goes in a link: the email carries a short one-way
 * code instead (chatHandle), and the console finds the chat from it after
 * the coordinator has signed in. Pure, tested in scripts/test/request-safety.test.mts.
 */
import { createHash } from "node:crypto";

/** The site's address, for links in emails. */
export function siteBase(): string {
  return (process.env.BASE_URL || "https://shifain.com").replace(/\/$/, "");
}

/** A short code for a chat that cannot be turned back into its session key. */
export function chatHandle(sessionId: string): string {
  return `c${createHash("sha256").update(`shifain-chat:${sessionId}`).digest("hex").slice(0, 20)}`;
}

/** Where the console opens this chat, and the case if there is one. */
export function coordinatorRequestLines(base: string, sessionId: string, caseReference: string | null | undefined): string[] {
  const chatLink = `${base}/admin/messages?tab=web&chat=${chatHandle(sessionId)}`;
  return [
    "Someone in the website chat asked to talk to a person.",
    caseReference ? `Their case: ${caseReference}` : "They have no case yet.",
    "",
    `Open the chat: ${chatLink}`,
    ...(caseReference ? [`Open the case: ${base}/admin/cases?d=case&ref=${encodeURIComponent(caseReference)}`] : []),
    "",
    "Nothing clinical is in this email.",
  ];
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * The same lines as HTML, with each "Label: https://…" line made a clear
 * link button, so it can be clicked in any mail app.
 */
export function opsEmailHtml(lines: string[]): string {
  const body = lines
    .map((line) => {
      const link = /^(.*?):?\s*(https:\/\/\S+)$/.exec(line.trim());
      if (link) {
        const label = link[1]?.trim() || "Open";
        return `<p style="margin:12px 0"><a href="${escapeHtml(link[2])}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;font-weight:600;padding:10px 18px;border-radius:8px">${escapeHtml(label)}</a></p>`;
      }
      return line ? `<p style="margin:4px 0">${escapeHtml(line)}</p>` : `<div style="height:8px"></div>`;
    })
    .join("");
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1f2937;line-height:1.5">${body}</div>`;
}
