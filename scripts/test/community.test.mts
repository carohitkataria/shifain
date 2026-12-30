/**
 * Connections between patients: who may ask whom, the seven-day pause after a
 * rejection, who sees what, and the order people are listed in. No database.
 *
 *   node --experimental-strip-types scripts/test/community.test.mts
 */
import assert from "node:assert/strict";
import {
  REJECT_BLOCK_DAYS,
  cleanMessage,
  closeness,
  mayContact,
  maySendRequest,
  mayView,
  pairKey,
  relationBetween,
  requestId,
  sortForMe,
  type ConnectionRequest,
} from "../../src/lib/community-rules.ts";

const now = Date.parse("2026-12-15T12:00:00Z");
const day = 86_400_000;
const joined = "2026-12-01T00:00:00Z";
const at = (daysAgo: number) => new Date(now - daysAgo * day).toISOString();
const request = (from: string, to: string, status: ConnectionRequest["status"], decidedDaysAgo: number | null = null): ConnectionRequest => ({
  _id: requestId(from, to),
  from,
  to,
  status,
  createdAt: at(10),
  decidedAt: decidedDaysAgo === null ? null : at(decidedDaysAgo),
});

// Where two people stand.
assert.equal(relationBetween("a", "a", [], now).state, "self");
assert.equal(relationBetween("a", "b", [], now).state, "none");
assert.equal(relationBetween("a", "b", [request("a", "b", "pending")], now).state, "sent");
assert.equal(relationBetween("b", "a", [request("a", "b", "pending")], now).state, "received", "the other side sees it as received");
assert.equal(relationBetween("a", "b", [request("a", "b", "accepted", 1)], now).state, "connected");
assert.equal(relationBetween("b", "a", [request("a", "b", "accepted", 1)], now).state, "connected", "connected both ways");

// A rejection pauses the sender for seven days, not the one who rejected.
const rejected = [request("a", "b", "rejected", 2)];
const blocked = relationBetween("a", "b", rejected, now);
assert.equal(blocked.state, "blocked");
assert.equal(blocked.state === "blocked" ? blocked.until : null, new Date(Date.parse(at(2)) + REJECT_BLOCK_DAYS * day).toISOString(), "blocked until seven days after the rejection");
assert.deepEqual(maySendRequest("a", { _id: "b", optedInAt: joined }, rejected, now), { ok: false, reason: "blocked", until: blocked.state === "blocked" ? blocked.until : "" });
assert.equal(relationBetween("a", "b", [request("a", "b", "rejected", 7)], now).state, "none", "after seven days they may ask again");
assert.equal(maySendRequest("a", { _id: "b", optedInAt: joined }, [request("a", "b", "rejected", 8)], now).ok, true);
assert.equal(maySendRequest("b", { _id: "a", optedInAt: joined }, rejected, now).ok, true, "the one who rejected may still ask later");

// Sending.
assert.deepEqual(maySendRequest("a", { _id: "b", optedInAt: joined }, [], now), { ok: true });
assert.deepEqual(maySendRequest("a", { _id: "a", optedInAt: joined }, [], now), { ok: false, reason: "self" });
assert.deepEqual(maySendRequest("a", { _id: "b", optedInAt: null }, [], now), { ok: false, reason: "private" }, "not joined: no requests");
assert.deepEqual(maySendRequest("a", { _id: "b", optedInAt: joined }, [request("a", "b", "pending")], now), { ok: false, reason: "pending" });
assert.deepEqual(maySendRequest("a", { _id: "b", optedInAt: joined }, [request("b", "a", "pending")], now), { ok: false, reason: "received" }, "they already asked: accept instead");
assert.deepEqual(maySendRequest("a", { _id: "b", optedInAt: null }, [request("a", "b", "accepted", 1)], now), { ok: false, reason: "connected" });

// Seeing and contacting.
assert.equal(mayView("a", { _id: "b", optedInAt: joined }, []), true, "joined: listed");
assert.equal(mayView("a", { _id: "b", optedInAt: null }, []), false, "nobody is shown until they join");
assert.equal(mayView("a", { _id: "b", optedInAt: null }, [request("b", "a", "accepted", 1)]), true, "connections still see each other");
assert.equal(mayView("a", { _id: "b" }, []), false, "a profile made before joining was a choice counts as not joined");
assert.equal(mayView("a", { _id: "a", optedInAt: null }, []), true, "my own profile");
assert.equal(mayContact(relationBetween("a", "b", [request("a", "b", "accepted", 1)], now)), true, "chat once connected");
assert.equal(mayContact(relationBetween("a", "b", [request("a", "b", "pending")], now)), false, "not before");

// Same city first, then same country, then the rest.
const me = { city: "Tashkent", country: "Uzbekistan" };
const people = [
  { name: "Zara", city: "Almaty", country: "Kazakhstan" },
  { name: "Bek", city: "Samarkand", country: "Uzbekistan" },
  { name: "Anvar", city: "tashkent ", country: "uzbekistan" },
  { name: "Aziz", city: "Tashkent", country: "Uzbekistan" },
];
assert.deepEqual(sortForMe(me, people).map((person) => person.name), ["Anvar", "Aziz", "Bek", "Zara"]);
assert.equal(closeness(me, people[2]), "city", "city and country compared without case or spaces");
assert.equal(closeness(me, people[1]), "country");
assert.equal(closeness(me, people[0]), null);
assert.equal(closeness({ city: "Tashkent", country: "Uzbekistan" }, { city: "Tashkent", country: "Kazakhstan" }), null, "a city of the same name in another country is not the same city");

// Messages.
assert.equal(cleanMessage("   "), null);
assert.equal(cleanMessage("  Hello!  "), "Hello!");
assert.equal(cleanMessage("a\n\n\n\nb"), "a\n\nb");
assert.equal(cleanMessage("x".repeat(1500))?.length, 1000);
assert.equal(pairKey("b", "a"), pairKey("a", "b"), "one conversation, whoever wrote first");

console.log("community: relations, seven-day pause, privacy, contacts, ordering and messages pass");
