import "server-only";
import crypto from "node:crypto";
import { getDb } from "./db";
import { accountForPhone, keyedHash, normalisePhone, safeEqual } from "./patient-auth";
import { isWhatsAppConfigured, sendWhatsAppCode } from "./whatsapp";
import { isTelegramGatewayConfigured, sendTelegramGatewayCode } from "./telegram-gateway";
import { canSendSms, checkVerifyCode, sendSmsCode } from "./sms";
import { channelsForNumber, type PhoneChannel } from "./phone-channel-rules";
import { familyCasesFor, type PatientCase } from "./cases";

/**
 * One-time codes sent to a mobile number, by SMS, WhatsApp or the Telegram
 * Gateway, in the order the number's country prefers (phone-channel-rules.ts:
 * India by SMS first, the CIS by Telegram first, most others by WhatsApp
 * first). Only senders that are set up are tried. Kept as a keyed hash, good
 * for ten minutes and five tries, one per minute per number. (The Telegram bot
 * sign-in needs no code: the bot confirms the number itself, see telegram-login.ts.)
 */
const TTL_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const RESEND_AFTER_MS = 60_000;

export type { PhoneChannel };
/** `external`: Twilio Verify sent a code of its own, so the first check asks Twilio (then the entered code is kept as the hash). */
type PhoneCode = { _id: string; codeHash: string; attempts: number; channel: PhoneChannel; createdAt: Date; expiresAt: Date; external?: "twilio-verify" | null };

/** "sent" says where it went when we know (an unknown number gets a plain "sent", nothing sent). */
export type PhoneCodeRequest = { status: "sent"; via?: PhoneChannel } | { status: "failed" } | { status: "invalid" } | { status: "dev"; code: string };

const SMS_TEXT = (code: string) => `${code} is your Shifain verification code. It works for ${TTL_MINUTES} minutes. Do not share it with anyone.`;

/** The senders set up on this server, by channel. */
export const phoneCodeSenders = (): Record<PhoneChannel, boolean> => ({ sms: canSendSms(), whatsapp: isWhatsAppConfigured(), telegram: isTelegramGatewayConfigured() });

const SEND: Record<PhoneChannel, (digits: string, code: string) => Promise<boolean | "verify">> = {
  sms: (digits, code) => (canSendSms(digits) ? sendSmsCode(digits, code, SMS_TEXT(code), TTL_MINUTES).then((sent) => (sent === "sent" ? true : sent)) : Promise.resolve(false)),
  whatsapp: (digits, code) => sendWhatsAppCode(digits, code),
  telegram: (digits, code) => sendTelegramGatewayCode(digits, code, TTL_MINUTES * 60),
};

const tailOf = (digits: string) => digits.slice(-9);

/** Whether this number belongs to an account or a case — the only numbers we send codes to. */
async function isKnownPhone(digits: string): Promise<boolean> {
  if (await accountForPhone(digits).catch(() => null)) return true;
  // A family member the patient invited signs in with their own number.
  if ((await familyCasesFor({ kind: "phone", digits }, 1).catch(() => [])).length) return true;
  const tail = tailOf(digits);
  const cases = await (await getDb())
    .collection<PatientCase>("cases")
    .find({ "patient.phone": { $regex: `${tail.slice(-4)}$` } }, { projection: { "patient.phone": 1 } })
    .limit(50)
    .toArray();
  return cases.some((record) => normalisePhone(record.patient.phone).endsWith(tail));
}

/**
 * Sends a code. An unknown number gets the same "sent" as a known one, so the
 * form cannot be used to find out who is a patient here.
 */
export async function requestPhoneCode(phoneInput: string, options: { signUp?: boolean } = {}): Promise<PhoneCodeRequest> {
  const digits = normalisePhone(phoneInput);
  if (digits.length < 8 || digits.length > 15) return { status: "invalid" };
  // Signing in: only numbers we know. Signing up: the visitor's own new number, proved by this code.
  if (!options.signUp && !(await isKnownPhone(digits))) return { status: "sent" };

  const now = new Date();
  const codes = (await getDb()).collection<PhoneCode>("phone_codes");
  const recent = await codes.findOne({ _id: digits }, { projection: { createdAt: 1 } });
  if (recent && now.getTime() - new Date(recent.createdAt).getTime() < RESEND_AFTER_MS) return { status: "sent" };

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  await codes.updateOne(
    { _id: digits },
    { $set: { codeHash: keyedHash(`${digits}:${code}`), attempts: 0, channel: "sms", createdAt: now, expiresAt: new Date(now.getTime() + TTL_MINUTES * 60_000), external: null } },
    { upsert: true },
  );
  await codes.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "expiresAt_ttl" }).catch(() => undefined);

  for (const channel of channelsForNumber(digits, phoneCodeSenders())) {
    const sent = await SEND[channel](digits, code).catch((error) => {
      console.error(`[shifain] phone code by ${channel} failed`, error);
      return false;
    });
    if (sent) {
      await codes.updateOne({ _id: digits }, { $set: { channel, external: sent === "verify" ? "twilio-verify" : null } });
      return { status: "sent", via: channel };
    }
  }
  if (process.env.NODE_ENV !== "production" && !Object.values(phoneCodeSenders()).some(Boolean)) {
    console.info(`[shifain] no phone code sender configured; code for ${digits}: ${code}`);
    return { status: "dev", code };
  }
  await codes.deleteOne({ _id: digits });
  return { status: "failed" };
}

/** Checks a code; the number's digits when it is right, otherwise null. One code, one sign-in. */
export async function verifyPhoneCode(phoneInput: string, code: string, options: { consume?: boolean } = {}): Promise<string | null> {
  const consume = options.consume ?? true;
  const digits = normalisePhone(phoneInput);
  const codes = (await getDb()).collection<PhoneCode>("phone_codes");
  const record = await codes.findOne({ _id: digits });
  if (!record || new Date(record.expiresAt).getTime() < Date.now()) return null;
  if (record.attempts >= MAX_ATTEMPTS) {
    await codes.deleteOne({ _id: digits });
    return null;
  }
  const entered = code.replace(/\s/g, "");
  if (record.external === "twilio-verify") {
    // Twilio made this code: ask Twilio once, then keep the right code as the hash for any later check.
    const answer = await checkVerifyCode(digits, entered);
    if (answer === "error") return null;
    if (answer === "wrong") {
      await codes.updateOne({ _id: digits }, { $inc: { attempts: 1 } });
      return null;
    }
    await codes.updateOne({ _id: digits }, { $set: { codeHash: keyedHash(`${digits}:${entered}`), external: null } });
  } else if (!safeEqual(record.codeHash, keyedHash(`${digits}:${entered}`))) {
    await codes.updateOne({ _id: digits }, { $inc: { attempts: 1 } });
    return null;
  }
  // Checked together with another code (sign-up), it is spent only once both are right.
  if (consume) await codes.deleteOne({ _id: digits });
  return digits;
}

/** Spends a code checked earlier with consume: false. */
export async function spendPhoneCode(phoneInput: string): Promise<void> {
  await (await getDb()).collection<PhoneCode>("phone_codes").deleteOne({ _id: normalisePhone(phoneInput) });
}

/** Whether phone codes can be offered here: a sender is set up, or this is local development. */
export const canSendPhoneCodes = () => Object.values(phoneCodeSenders()).some(Boolean) || process.env.NODE_ENV !== "production";
