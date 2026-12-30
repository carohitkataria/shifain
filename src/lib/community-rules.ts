/**
 * Connections: a small network of patients and their family members, so
 * people from the same city and country find each other while they are away
 * for treatment. Pure rules, no database, tested in
 * scripts/test/community.test.mts.
 *
 *   - Everyone who signs in (a patient, or a family member the patient
 *     invited) has their own profile: name, city and country, nothing else.
 *   - Joining is their choice: nobody is listed until they say yes, and they
 *     can leave again. Someone who is not listed cannot be sent a request;
 *     people already connected still see each other.
 *   - A request is accepted or rejected by the person it was sent to. After a
 *     rejection the sender cannot ask again for seven days.
 *   - Once connected, the two can chat. Phone numbers and photos are never shown.
 */

export const REJECT_BLOCK_DAYS = 7;
const DAY = 86_400_000;

export type ProfileKind = "patient" | "family";

export type CommunityProfile = {
  /** Opaque id, used in links and on requests: never an email or phone. */
  _id: string;
  /** Who signed in: "e:<email>" or "p:<digits>". Never shown to others. */
  owner: string;
  kind: ProfileKind;
  name: string;
  city: string | null;
  country: string | null;
  /** When they agreed to be listed; null or missing (profiles made before joining was a choice) means they have not. */
  optedInAt?: string | null;
  locale: string;
  createdAt: string;
  updatedAt: string;
};

/** Whether other patients may find this person: only after they joined. */
export const isListed = (profile: Pick<CommunityProfile, "optedInAt">) => Boolean(profile.optedInAt);

export type RequestStatus = "pending" | "accepted" | "rejected";

/** One per direction: `${from}>${to}`. */
export type ConnectionRequest = {
  _id: string;
  from: string;
  to: string;
  status: RequestStatus;
  createdAt: string;
  decidedAt: string | null;
};

export type Relation =
  | { state: "self" }
  | { state: "none" }
  | { state: "sent" }
  | { state: "received"; requestId: string }
  | { state: "connected" }
  /** They rejected my request: I may ask again from `until`. */
  | { state: "blocked"; until: string };

export const requestId = (from: string, to: string) => `${from}>${to}`;

/** Where two profiles stand, from my side. */
export function relationBetween(me: string, other: string, requests: ConnectionRequest[], now: number = Date.now()): Relation {
  if (me === other) return { state: "self" };
  const mine = requests.find((item) => item.from === me && item.to === other);
  const theirs = requests.find((item) => item.from === other && item.to === me);
  if (mine?.status === "accepted" || theirs?.status === "accepted") return { state: "connected" };
  if (theirs?.status === "pending") return { state: "received", requestId: theirs._id };
  if (mine?.status === "pending") return { state: "sent" };
  if (mine?.status === "rejected" && mine.decidedAt) {
    const until = Date.parse(mine.decidedAt) + REJECT_BLOCK_DAYS * DAY;
    if (now < until) return { state: "blocked", until: new Date(until).toISOString() };
  }
  return { state: "none" };
}

export type SendCheck = { ok: true } | { ok: false; reason: "self" | "private" | "connected" | "pending" | "received" | "blocked"; until?: string };

/** Whether I may send this person a request now. */
export function maySendRequest(me: string, other: Pick<CommunityProfile, "_id" | "optedInAt">, requests: ConnectionRequest[], now: number = Date.now()): SendCheck {
  const relation = relationBetween(me, other._id, requests, now);
  switch (relation.state) {
    case "self":
      return { ok: false, reason: "self" };
    case "connected":
      return { ok: false, reason: "connected" };
    case "sent":
      return { ok: false, reason: "pending" };
    case "received":
      return { ok: false, reason: "received" };
    case "blocked":
      return { ok: false, reason: "blocked", until: relation.until };
  }
  if (!isListed(other)) return { ok: false, reason: "private" };
  return { ok: true };
}

/** Whether I may see this profile at all: my own, a listed one, or someone I am connected to. */
export function mayView(me: string, profile: Pick<CommunityProfile, "_id" | "optedInAt">, requests: ConnectionRequest[]): boolean {
  if (profile._id === me) return true;
  if (isListed(profile)) return true;
  return relationBetween(me, profile._id, requests).state === "connected";
}

/** Chat: connected people only. */
export const mayContact = (relation: Relation) => relation.state === "connected";

const same = (a: string | null | undefined, b: string | null | undefined) =>
  Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());

/** People from my city first, then my country, then everyone else; by name within each. */
export function sortForMe<T extends Pick<CommunityProfile, "name" | "city" | "country">>(me: Pick<CommunityProfile, "city" | "country">, people: T[]): T[] {
  const rank = (person: T) => (same(person.city, me.city) && same(person.country, me.country) ? 0 : same(person.country, me.country) ? 1 : 2);
  return [...people].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** How close: same city, same country, or neither (for the badge on each person). */
export function closeness(me: Pick<CommunityProfile, "city" | "country">, person: Pick<CommunityProfile, "city" | "country">): "city" | "country" | null {
  if (same(person.city, me.city) && same(person.country, me.country)) return "city";
  return same(person.country, me.country) ? "country" : null;
}

/** A chat message: short, plain text, no blank spam. */
export const MAX_MESSAGE = 1000;
export function cleanMessage(text: string): string | null {
  const value = text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, MAX_MESSAGE);
  return value ? value : null;
}

/** Both sides of a conversation share one key, whoever wrote first. */
export const pairKey = (a: string, b: string) => [a, b].sort().join("|");
