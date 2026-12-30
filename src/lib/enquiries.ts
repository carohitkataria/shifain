import "server-only";
import { cache } from "react";
import { getDb, readOr } from "./db";
import { conversations, telegramUnfinished, webChats } from "./console";
import { chatHandle } from "./ops-links";
import { chatNotice } from "./notice-rules";
import type { Lead } from "./partners";
import type { Contact, DeskLog } from "./queue-rules";

/**
 * People who reached Shifain and have no case yet: a website chat, a Telegram
 * chat, a lead. Who holds each one and what was said to them is kept here, by
 * one key per person, whatever the channel stores.
 */

export type EnquiryKind = "web" | "telegram" | "lead";
export type EnquiryHold = {
  /** "web:<chat code>", "telegram:<chat id>" or "lead:<id>". */
  _id: string;
  coordinatorId: string | null;
  takenAt: string | null;
  desk?: DeskLog | null;
  closedAt?: string | null;
  closedWhy?: string | null;
  caseReference?: string | null;
};

const HOLDS = "desk_enquiries";
const now = () => new Date().toISOString();
const holds = async () => (await getDb()).collection<EnquiryHold>(HOLDS);

export type Enquiry = {
  key: string;
  kind: EnquiryKind;
  /** What the channel calls it: the chat's session, the Telegram chat, the lead. Never put a chat's session in a coordinator's address. */
  source: string;
  name: string | null;
  phone: string | null;
  country: string | null;
  need: string | null;
  email: string | null;
  /** When it last needed us: what the person last did. */
  at: string;
  /** Messages waiting on a person. */
  waiting: number;
  /** Why it is in the queue, in a few words; null when nothing about it waits. */
  label: string | null;
  /** The case this chat already belongs to, when it does. */
  caseReference: string | null;
  hold: EnquiryHold | null;
};

const leadsRead = cache(() =>
  readOr<Lead[]>([], (db) => db.collection<Lead>("leads").find({ status: { $nin: ["converted", "lost"] } } as never).sort({ createdAt: -1 }).limit(300).toArray()),
);

/** Every enquiry the desk could work, whether or not something waits on it now. */
export const enquiries = cache(async (): Promise<Enquiry[]> => {
  const [chats, telegram, leads, convs, held] = await Promise.all([webChats(), telegramUnfinished(), leadsRead(), conversations(), readOr<EnquiryHold[]>([], (db) => db.collection<EnquiryHold>(HOLDS).find({}).limit(2000).toArray())]);
  const hold = new Map(held.map((item) => [item._id, item]));
  const at = Date.now();
  const out: Enquiry[] = [];
  const add = (item: Omit<Enquiry, "hold">) => {
    const own = hold.get(item.key) ?? null;
    // Closed, until they write again.
    const done = own?.closedAt && own.closedAt >= item.at;
    out.push({ ...item, label: done || own?.caseReference ? null : item.label, hold: own });
  };

  for (const chat of chats) {
    const notice = chatNotice(chat, at, "Website chat", "");
    add({ key: `web:${chatHandle(chat.id)}`, kind: "web", source: chat.id, name: chat.name, phone: chat.phone, country: chat.country, need: chat.treatment, email: null, at: chat.updatedAt, waiting: chat.waiting, label: !notice ? null : chat.waiting ? (chat.handoff ? "Wrote back in the chat" : "Asked for a person in the chat") : "Left the chat before finishing", caseReference: chat.caseReference });
  }

  const talk = new Map(convs.filter((row) => row.channel === "telegram" && row.botRole !== "partner").map((row) => [row.telegramChatId, row]));
  const seen = new Set<number>();
  for (const intake of telegram) {
    seen.add(intake.telegramChatId);
    const row = talk.get(intake.telegramChatId);
    const { fields } = intake;
    const notice = chatNotice({ id: intake._id, name: fields.name, phone: fields.phone, caseReference: intake.caseReference, waiting: 0, handoff: false, updatedAt: intake.updatedAt }, at, "Telegram", "");
    add({ key: `telegram:${intake.telegramChatId}`, kind: "telegram", source: String(intake.telegramChatId), name: fields.name ?? row?.name ?? null, phone: fields.phone, country: fields.country, need: fields.treatment, email: null, at: intake.updatedAt, waiting: row?.waiting ?? 0, label: notice ? "Stopped on Telegram before finishing" : row?.waiting ? "Wrote on Telegram" : null, caseReference: intake.caseReference });
  }
  for (const [chatId, row] of talk) {
    if (chatId === null || seen.has(chatId)) continue;
    add({ key: `telegram:${chatId}`, kind: "telegram", source: String(chatId), name: row.name, phone: null, country: null, need: null, email: null, at: row.waitingSince ?? row.at, waiting: row.waiting, label: row.waiting ? "Wrote on Telegram" : null, caseReference: row.caseRef });
  }

  for (const lead of leads) {
    add({ key: `lead:${lead._id}`, kind: "lead", source: lead._id, name: lead.name, phone: lead.phone, country: lead.country, need: lead.need, email: lead.email, at: lead.createdAt, waiting: 0, label: lead.status === "new" ? "New lead" : null, caseReference: lead.caseReference });
  }
  return out;
});

export const findEnquiry = async (key: string): Promise<Enquiry | null> => (await enquiries()).find((item) => item.key === key) ?? null;

// ---------------------------------------------------------------- who holds it

const isDuplicate = (error: unknown) => (error as { code?: number } | null)?.code === 11000;

/** Takes an enquiry nobody holds. The first one there has it. */
export async function takeEnquiry(key: string, coordinatorId: string): Promise<boolean> {
  try {
    const result = await (await holds()).updateOne({ _id: key, coordinatorId: null }, { $set: { coordinatorId, takenAt: now(), closedAt: null } }, { upsert: true });
    return result.matchedCount + result.upsertedCount === 1;
  } catch (error) {
    // It has a holder already, so the insert met the same key.
    if (isDuplicate(error)) return false;
    throw error;
  }
}

/** The owner gives it to someone, or back to everyone. */
export async function assignEnquiry(key: string, coordinatorId: string | null, handover?: { by: string; note: string }): Promise<void> {
  await (await holds()).updateOne({ _id: key }, { $set: { coordinatorId, takenAt: coordinatorId ? now() : null, closedAt: null, ...(handover ? { "desk.handover": { at: now(), ...handover } } : {}) } as never }, { upsert: true });
}

export async function closeEnquiry(key: string, why: string | null, caseReference: string | null = null): Promise<void> {
  await (await holds()).updateOne({ _id: key }, { $set: { closedAt: now(), closedWhy: why, ...(caseReference ? { caseReference } : {}) }, $setOnInsert: { coordinatorId: null, takenAt: null } }, { upsert: true });
}

export async function logEnquiryContact(key: string, contact: Contact, nextCallAt: string | null): Promise<void> {
  await (await holds()).updateOne({ _id: key }, { $push: { "desk.contacts": contact }, $set: { "desk.nextCallAt": nextCallAt }, $setOnInsert: { coordinatorId: null, takenAt: null } } as never, { upsert: true });
}
