import "server-only";
import { cache } from "react";
import { notifications } from "./console";
import type { DeskActor } from "./desk";
import { casesForCoordinator, type JourneyCase } from "./journey";
import { arrivalDate } from "./journey-rules";
import { readOr } from "./db";
import type { CrmMessage } from "./crm-messages";
import { byUrgency, caseNotices, type Notice } from "./notice-rules";
import { indiaToday } from "./patient-app";

/** One of the coordinator's patients, with what the list shows. */
export type DeskRow = {
  record: JourneyCase;
  unread: number;
  lastMessage: { text: string; at: string } | null;
  arrival: string | null;
  notices: Notice[];
};

/** A coordinator's patients and what each one is waiting for, in one read of the messages. */
export const coordinatorDesk = cache(async (coordinatorId: string): Promise<DeskRow[]> => {
  const cases = await casesForCoordinator(coordinatorId);
  const messages = cases.length
    ? await readOr<CrmMessage[]>([], (db) =>
        db
          .collection<CrmMessage>("crm_messages")
          .find({ caseReference: { $in: cases.map((record) => record._id) }, channel: "portal" })
          .sort({ createdAt: -1 })
          .limit(1500)
          .toArray(),
      )
    : [];
  const today = indiaToday();
  const now = Date.now();
  return cases.map((record) => {
    // Newest first, so the leading inbound run is what has not been answered.
    const own = messages.filter((message) => message.caseReference === record._id);
    const firstReply = own.findIndex((message) => message.direction === "outbound");
    const unread = firstReply === -1 ? own.length : firstReply;
    const link = (reference: string, part?: string) => `/coordinator/${encodeURIComponent(reference)}${part && part !== "plan" ? `#${part}` : ""}`;
    const notices = caseNotices(record, { audience: "coordinator", today, now, link });
    if (unread && record.status !== "closed") {
      notices.push({ key: `message:${record._id}:${own[0].createdAt}`, icon: "msg", tone: "rose", title: `${record.patient.name} is waiting for a reply`, sub: own[0].text, href: link(record._id, "messages"), at: own[unread - 1].createdAt, rank: 0 });
    }
    return { record, unread, lastMessage: own[0] ? { text: own[0].text, at: own[0].createdAt } : null, arrival: arrivalDate(record), notices: notices.sort(byUrgency) };
  });
});

/** What this person has waiting: the whole console for the owner, their own patients for a coordinator. */
export async function noticesFor(actor: DeskActor): Promise<Notice[]> {
  if (actor.kind === "admin") return notifications();
  return (await coordinatorDesk(actor.user._id)).flatMap((row) => row.notices).sort(byUrgency);
}
