/**
 * Which way a one-time code reaches a mobile number: by the country the
 * number belongs to, through the senders that are set up.
 */
import assert from "node:assert/strict";
import { channelsForNumber, countryOfNumber, phoneChannelOrder } from "../../src/lib/phone-channel-rules.ts";
import { codeDestinations } from "../../src/lib/access-rules.ts";

// The country from the number's prefix, longest prefix first.
assert.equal(countryOfNumber("919812345678"), "IN");
assert.equal(countryOfNumber("998901234567"), "UZ");
assert.equal(countryOfNumber("971501234567"), "AE");
assert.equal(countryOfNumber("14155550100"), "US");
assert.equal(countryOfNumber("123"), null, "too short to tell");

// India verifies by SMS first; the CIS by Telegram; most others by WhatsApp.
assert.deepEqual(phoneChannelOrder("IN"), ["sms", "whatsapp", "telegram"]);
assert.deepEqual(phoneChannelOrder("UZ"), ["telegram", "sms", "whatsapp"]);
assert.deepEqual(phoneChannelOrder("NG"), ["whatsapp", "telegram", "sms"]);
assert.deepEqual(phoneChannelOrder(null), ["whatsapp", "telegram", "sms"]);

// Only senders that are set up are tried.
const all = { sms: true, whatsapp: true, telegram: true };
assert.deepEqual(channelsForNumber("919812345678", all), ["sms", "whatsapp", "telegram"]);
assert.deepEqual(channelsForNumber("919812345678", { whatsapp: true }), ["whatsapp"], "no SMS set up: WhatsApp still works for India");
assert.deepEqual(channelsForNumber("998901234567", { sms: true, whatsapp: true }), ["sms", "whatsapp"]);
assert.deepEqual(channelsForNumber("998901234567", {}), []);

// Codes for a case follow the same order, after a Telegram chat the number already proved.
const indian = { patient: { phone: "+91 98123 45678", email: "a@example.com" }, accountEmail: null };
assert.deepEqual(
  codeDestinations(indian, { telegramVerifiedPhones: [], whatsapp: true, email: true, sms: true, telegramGateway: true }).map((item) => item.via),
  ["sms", "whatsapp", "telegram", "email"],
);
const uzbek = { patient: { phone: "+998 90 123 45 67", email: null }, accountEmail: null };
assert.deepEqual(
  codeDestinations(uzbek, { telegramVerifiedPhones: ["998901234567"], whatsapp: true, email: true, sms: true, telegramGateway: true }).map((item) => item.via),
  ["telegram", "sms", "whatsapp"],
  "a proved Telegram chat once, never the gateway as well",
);

console.log("phone channels: country of a number, order by country, set-up senders and case codes pass");
