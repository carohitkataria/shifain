import "server-only";
import crypto from "node:crypto";
import { getDb } from "./db";
import { isPatientOf } from "./access-rules";
import type { PortalData } from "./patient-portal";
import {
  cleanMessage,
  maySendRequest,
  pairKey,
  relationBetween,
  requestId,
  type CommunityProfile,
  type ConnectionRequest,
  type SendCheck,
} from "./community-rules";

/**
 * Connections between patients (and their family members): profiles,
 * requests, and a small chat once connected. The rules
 * are in community-rules.ts; this file only reads and writes.
 */

const PROFILES = "community_profiles";
const REQUESTS = "community_requests";
const MESSAGES = "community_messages";

export type CommunityMessage = { _id: string; pair: string; from: string; to: string; text: string; at: string; readAt: string | null };

const now = () => new Date().toISOString();
const newId = (prefix: string) => `${prefix}_${crypto.randomBytes(9).toString("hex")}`;

let indexed = false;
async function ensureIndexes() {
  if (indexed) return;
  const db = await getDb();
  await Promise.all([
    db.collection(PROFILES).createIndex({ owner: 1 }, { unique: true }),
    db.collection(PROFILES).createIndex({ optedInAt: 1, updatedAt: -1 }),
    db.collection(REQUESTS).createIndex({ to: 1, status: 1 }),
    db.collection(REQUESTS).createIndex({ from: 1, status: 1 }),
    db.collection(MESSAGES).createIndex({ pair: 1, at: -1 }),
    db.collection(MESSAGES).createIndex({ to: 1, readAt: 1 }),
  ]).catch((error) => console.error("[shifain] could not create connection indexes", error));
  indexed = true;
}

/** Who signed in, as the profile's owner key. A phone that belongs to an account uses the account's email, so one person has one profile. */
function ownerOf(portal: PortalData): string {
  if (portal.account) return `e:${portal.account._id}`;
  return portal.identity.kind === "email" ? `e:${portal.identity.email.toLowerCase()}` : `p:${portal.identity.digits}`;
}

/**
 * The signed-in person's profile, made on their first visit from what we
 * already know: their account, their own case, or the family entry the
 * patient made for them. Not listed until they choose to join.
 */
export async function myProfile(portal: PortalData): Promise<CommunityProfile> {
  await ensureIndexes();
  const db = await getDb();
  const owner = ownerOf(portal);
  const existing = await db.collection<CommunityProfile>(PROFILES).findOne({ owner });
  if (existing) return existing;

  const { identity, account, cases } = portal;
  const own = cases.find((record) => isPatientOf(identity, record)) ?? null;
  const family = own ? null : cases.find((record) => !isPatientOf(identity, record)) ?? null;
  const member = family
    ? (family.family ?? []).find((item) =>
        identity.kind === "email" ? (item.email ?? "").toLowerCase() === identity.email.toLowerCase() : Boolean(item.phone && item.phone.replace(/\D/g, "").endsWith(identity.digits.slice(-9))),
      ) ?? null
    : null;

  const accountName = account ? [account.firstName, account.lastName].filter(Boolean).join(" ").trim() : "";
  const caseName = own && own.patient.name !== "Website patient" && own.patient.name !== "Telegram patient" ? own.patient.name : "";
  const profile: CommunityProfile = {
    _id: newId("pr"),
    owner,
    kind: member && !account && !own ? "family" : "patient",
    name: (accountName || caseName || member?.name || "Shifain member").slice(0, 80),
    city: account?.city ?? null,
    country: account?.country || own?.patient.country || family?.patient.country || null,
    optedInAt: null,
    locale: account?.locale ?? own?.locale ?? "en",
    createdAt: now(),
    updatedAt: now(),
  };
  await db.collection<CommunityProfile>(PROFILES).updateOne({ owner }, { $setOnInsert: profile }, { upsert: true });
  return (await db.collection<CommunityProfile>(PROFILES).findOne({ owner })) ?? profile;
}

export async function updateProfile(id: string, patch: Partial<Pick<CommunityProfile, "name" | "city" | "country" | "optedInAt">>): Promise<void> {
  const db = await getDb();
  await db.collection<CommunityProfile>(PROFILES).updateOne({ _id: id }, { $set: { ...patch, updatedAt: now() } });
}

export async function profilesById(ids: string[]): Promise<Map<string, CommunityProfile>> {
  if (ids.length === 0) return new Map();
  const db = await getDb();
  const rows = await db.collection<CommunityProfile>(PROFILES).find({ _id: { $in: [...new Set(ids)] } }).toArray();
  return new Map(rows.map((row) => [row._id, row]));
}

/** Everyone who joined, but me. */
export async function publicProfiles(me: string, limit = 500): Promise<CommunityProfile[]> {
  const db = await getDb();
  return db.collection<CommunityProfile>(PROFILES).find({ optedInAt: { $ne: null }, _id: { $ne: me } }).sort({ updatedAt: -1 }).limit(limit).toArray();
}

/** Every request I sent or received. */
export async function requestsOf(me: string): Promise<ConnectionRequest[]> {
  const db = await getDb();
  return db.collection<ConnectionRequest>(REQUESTS).find({ $or: [{ from: me }, { to: me }] }).toArray();
}

/** Sends a request, if the rules allow it now (checked again here, on fresh data). */
export async function sendRequest(from: string, to: string): Promise<SendCheck> {
  const db = await getDb();
  const [target, requests] = await Promise.all([db.collection<CommunityProfile>(PROFILES).findOne({ _id: to }), requestsOf(from)]);
  if (!target) return { ok: false, reason: "private" };
  const check = maySendRequest(from, target, requests);
  if (!check.ok) return check;
  await db.collection<ConnectionRequest>(REQUESTS).updateOne(
    { _id: requestId(from, to) },
    { $set: { from, to, status: "pending", createdAt: now(), decidedAt: null } },
    { upsert: true },
  );
  return check;
}

/** The person a request was sent to accepts or rejects it. */
export async function decideRequest(me: string, from: string, accept: boolean): Promise<boolean> {
  const db = await getDb();
  const result = await db.collection<ConnectionRequest>(REQUESTS).updateOne(
    { _id: requestId(from, me), to: me, status: "pending" },
    { $set: { status: accept ? "accepted" : "rejected", decidedAt: now() } },
  );
  return result.modifiedCount === 1;
}

/** Either side may end a connection; the chat stays only as history for neither (it is removed). */
export async function removeConnection(me: string, other: string): Promise<void> {
  const db = await getDb();
  await db.collection<ConnectionRequest>(REQUESTS).deleteMany({ _id: { $in: [requestId(me, other), requestId(other, me)] }, status: "accepted" });
  await db.collection<CommunityMessage>(MESSAGES).deleteMany({ pair: pairKey(me, other) });
}

/** I take back a request they have not answered yet. */
export async function withdrawRequest(me: string, other: string): Promise<void> {
  const db = await getDb();
  await db.collection<ConnectionRequest>(REQUESTS).deleteOne({ _id: requestId(me, other), status: "pending" });
}

// ---------------------------------------------------------------- chat

export async function conversation(me: string, other: string, limit = 100): Promise<CommunityMessage[]> {
  const db = await getDb();
  const rows = await db.collection<CommunityMessage>(MESSAGES).find({ pair: pairKey(me, other) }).sort({ at: -1 }).limit(limit).toArray();
  await db.collection<CommunityMessage>(MESSAGES).updateMany({ pair: pairKey(me, other), to: me, readAt: null }, { $set: { readAt: now() } });
  return rows.reverse();
}

/** Sends a message between two connected people. False when they are not connected or the text is empty. */
export async function sendChat(from: string, to: string, text: string): Promise<boolean> {
  const clean = cleanMessage(text);
  if (!clean) return false;
  const requests = await requestsOf(from);
  if (relationBetween(from, to, requests).state !== "connected") return false;
  const db = await getDb();
  await db.collection<CommunityMessage>(MESSAGES).insertOne({ _id: newId("cm"), pair: pairKey(from, to), from, to, text: clean, at: now(), readAt: null });
  return true;
}

/** Unread messages per sender, for the badges. */
export async function unreadFrom(me: string): Promise<Map<string, number>> {
  const db = await getDb();
  const rows = await db
    .collection<CommunityMessage>(MESSAGES)
    .aggregate<{ _id: string; count: number }>([{ $match: { to: me, readAt: null } }, { $group: { _id: "$from", count: { $sum: 1 } } }])
    .toArray();
  return new Map(rows.map((row) => [row._id, row.count]));
}
