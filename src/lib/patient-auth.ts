import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import { getDb, isDatabaseConfigured } from "./db";
import { isMailConfigured, send } from "./mailer";
import { emailMatcher, familyCasesFor, type PatientCase } from "./cases";
import { normalisePhone, phonesMatch } from "./access-rules";
import { allowHit } from "./rate-limit";

export { normalisePhone };

export const PATIENT_COOKIE = "shifain_patient";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

function secret(): string {
  const value = process.env.PARTNER_SECRET || process.env.ADMIN_SECRET;
  if (value && value.length >= 16) return value;
  if (process.env.NODE_ENV === "production") {
    throw new Error("PARTNER_SECRET must be set (at least 16 characters) in production.");
  }
  return "shifain-development-secret-do-not-use-in-production";
}

const sign = (payload: string) =>
  crypto.createHmac("sha256", secret()).update(payload).digest("base64url");

/** The same keyed hash, for one-time codes kept by sibling modules (phone codes). */
export const keyedHash = (value: string) => sign(`code:${value}`);
/**
 * A patient session is signed under its own label: the partner and admin
 * cookies may share the secret, and a patient token must never read as one
 * of theirs (a patient address ending in ".doctor" would otherwise look like
 * a partner id and role).
 */
const signSession = (payload: string) => sign(`patient-session:${payload}`);

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * The case a patient means by its number and the phone number they gave us.
 * This only finds the case: it proves nothing, since both can be known to
 * someone else. Access follows a one-time code sent to a contact already on
 * the case (case-codes.ts).
 */
export async function findCaseForSignIn(reference: string, phone: string): Promise<PatientCase | null> {
  const db = await getDb();
  const record = await db.collection<PatientCase>("cases").findOne({ _id: reference.trim().toUpperCase() });
  return record && phonesMatch(record.patient.phone, phone) ? record : null;
}

/** Without "remember me": the cookie ends with the browser, and the session within half a day regardless. */
const SHORT_SESSION_SECONDS = 60 * 60 * 12;

export type SessionOptions = { remember?: boolean };

/**
 * When this browser last proved who it is. Every session starts from a proof —
 * a one-time code, a Telegram-verified number, a password or Google — so the
 * moment a session starts is the moment of verification. Sensitive actions
 * (reports, payment links, family, contact details) ask for a fresh code once
 * it is older than the window in Settings.
 */
export const VERIFIED_COOKIE = "shifain_verified";

async function setSession(subject: string, { remember = true }: SessionOptions): Promise<void> {
  const now = Date.now();
  const expires = now + (remember ? MAX_AGE_SECONDS : SHORT_SESSION_SECONDS) * 1000;
  const payload = `${subject}.${expires}`;
  const jar = await cookies();
  const options = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    ...(remember ? { maxAge: MAX_AGE_SECONDS } : {}),
  };
  jar.set(PATIENT_COOKIE, `${payload}.${signSession(payload)}`, options);
  jar.set(VERIFIED_COOKIE, `${now}.${sign(`verified:${subject}:${now}`)}`, options);
}

/** When the signed-in patient last verified, in milliseconds; null if not signed in or unknown. */
export async function verifiedAt(): Promise<number | null> {
  const jar = await cookies();
  const token = jar.get(PATIENT_COOKIE)?.value;
  const proof = jar.get(VERIFIED_COOKIE)?.value;
  if (!token || !proof) return null;
  const identity = readToken(token);
  if (!identity) return null;
  const subject = identity.kind === "email" ? `e:${identity.email}` : identity.digits;
  const at = proof.indexOf(".");
  const when = Number(proof.slice(0, at));
  if (!Number.isFinite(when) || !safeEqual(proof.slice(at + 1), sign(`verified:${subject}:${when}`))) return null;
  return when;
}

export async function startPatientSession(phone: string, options: SessionOptions = {}): Promise<void> {
  await setSession(normalisePhone(phone), options);
}

export async function endPatientSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(PATIENT_COOKIE);
  jar.delete(VERIFIED_COOKIE);
}

/** The signed-in patient's phone number, or null. */
export async function currentPatientPhone(): Promise<string | null> {
  const jar = await cookies();
  const token = jar.get(PATIENT_COOKIE)?.value;
  if (!token) return null;

  const identity = readToken(token);
  return identity?.kind === "phone" ? identity.digits : null;
}

// ------------------------------------------------------------ email sign-in

const CODE_TTL_MINUTES = 15;
const MAX_ATTEMPTS = 5;
const RESEND_AFTER_MS = 60 * 1000;

/** What a patient gives us to open an account, before any case exists. */
export type SignUpDetails = {
  firstName: string;
  lastName: string;
  /** Street address, main city and PIN / postal code; required at sign-up (December 2026 on). */
  address?: string;
  city?: string;
  postalCode?: string;
  country: string;
  dial: string;
  phone: string;
  locale: string;
  /** How they want to be reached, chosen at sign-up (Telegram or WhatsApp suggested by country). */
  channels?: import("./journey-rules").ContactChannel[];
  mainChannel?: import("./journey-rules").ContactChannel;
  /** Female or male; none when they prefer not to say. The translator speaks in a voice of this gender. */
  gender?: "male" | "female";
};

/**
 * A patient's account: who they are, verified by a code sent to their email.
 * Cases attach to it by that email, so it can exist long before the first case.
 */
export type PatientAccount = SignUpDetails & {
  _id: string; // the email, lower-cased
  email: string;
  /** scrypt hash of the password, once the patient has set one (see patient-password.ts). */
  passwordHash?: string;
  passwordSetAt?: string;
  /** When the mobile number was proved by a one-time code (at sign-up). */
  phoneVerifiedAt?: string;
  createdAt: string;
  updatedAt: string;
};

type SignInCode = {
  _id: string;
  email: string;
  codeHash: string;
  attempts: number;
  createdAt: Date;
  expiresAt: Date;
  /** Present when the code finishes a sign-up; the account is created only once the code is entered. */
  signUp?: SignUpDetails | null;
  /** The sign-up's password, already hashed (never the password itself); set on the account with it. */
  signUpPasswordHash?: string | null;
  /** A code also went to the sign-up's mobile number, and must come back with this one. */
  signUpPhoneCheck?: boolean;
};

const hashCode = (email: string, code: string) =>
  crypto.createHmac("sha256", secret()).update(`${email.toLowerCase()}:${code}`).digest("base64url");

export const normaliseEmail = (value: string) => value.trim().toLowerCase();

export async function getPatientAccount(email: string): Promise<PatientAccount | null> {
  const db = await getDb();
  return db.collection<PatientAccount>("patient_accounts").findOne({ _id: normaliseEmail(email) });
}

/** The account whose phone number this is, if one has it (the whole number, with or without its country code). */
export async function accountForPhone(digits: string): Promise<PatientAccount | null> {
  const tail = normalisePhone(digits).slice(-9);
  if (tail.length < 9) return null;
  const db = await getDb();
  const candidates = await db
    .collection<PatientAccount>("patient_accounts")
    .find({ phone: { $regex: `${tail.slice(-4)}$` } })
    .limit(50)
    .toArray();
  return candidates.find((account) => phonesMatch(`${account.dial}${account.phone}`, digits)) ?? null;
}

/** The patient account behind a case: by its email, else by its phone number. */
export async function accountForCase(patient: { email: string | null; phone: string }): Promise<PatientAccount | null> {
  if (patient.email) {
    const byEmail = await getPatientAccount(patient.email);
    if (byEmail) return byEmail;
  }
  return patient.phone ? accountForPhone(patient.phone) : null;
}

/** "House 12, Main Road, Chennai 600001" from the address given at sign-up; null when there is none. */
export function addressLine(account: Pick<PatientAccount, "address" | "city" | "postalCode"> | null): string | null {
  if (!account) return null;
  const place = [account.city, account.postalCode].filter(Boolean).join(" ");
  const line = [account.address, place].filter(Boolean).join(", ");
  return line || null;
}

/** Whether this address may sign in: it has an account, or a case was opened with it. */
async function isKnownEmail(email: string): Promise<boolean> {
  const db = await getDb();
  const [account, record, invited] = await Promise.all([
    db.collection<PatientAccount>("patient_accounts").findOne({ _id: email }, { projection: { _id: 1 } }),
    db.collection<PatientCase>("cases").findOne(
      { $or: [{ "patient.email": emailMatcher(email) }, { accountEmail: emailMatcher(email) }] },
      { projection: { _id: 1 } },
    ),
    // A family member the patient invited signs in with their own address.
    familyCasesFor({ kind: "email", email }, 1).catch(() => []),
  ]);
  return Boolean(account || record || invited.length);
}

function codeEmail(code: string, signUp: boolean): { subject: string; text: string; html: string } {
  const subject = signUp ? "Your Shifain verification code" : "Your Shifain sign-in code";
  const lead = signUp ? "Use this code to finish creating your Shifain account:" : "Use this code to sign in to Shifain:";
  const text = `${lead}\n\n${code}\n\nIt works for the next ${CODE_TTL_MINUTES} minutes. If you did not ask for it, you can ignore this email.`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#0a1a47;max-width:480px;margin:0 auto;padding:24px">
<p style="font-size:20px;font-weight:700;color:#722be4;margin:0 0 16px">Shifain</p>
<p style="font-size:16px;margin:0 0 16px">${lead}</p>
<p style="font-size:32px;font-weight:700;letter-spacing:8px;background:#f4ecff;color:#722be4;text-align:center;border-radius:12px;padding:16px;margin:0 0 16px">${code}</p>
<p style="font-size:14px;color:#3f4a69;margin:0">It works for the next ${CODE_TTL_MINUTES} minutes. If you did not ask for it, you can ignore this email.</p>
</div>`;
  return { subject, text, html };
}

export type CodeRequest =
  /** A code was emailed, or the address is unknown and nothing was sent; the page says the same either way. */
  | { status: "sent" }
  /** The code could not be emailed. It is never shown on the page instead: that would let anyone sign in as anyone. */
  | { status: "mail-failed" }
  /** Development only, with no mail provider: the code, so the flow can be tried locally. */
  | { status: "dev"; code: string };

/**
 * Issues a six-digit code by email, to sign in or to finish signing up.
 *
 * For sign-in, an address we have never seen gets the same answer as one we
 * have — "check your inbox" — so the page cannot be used to find out who is a
 * patient here. A sign-up always gets a code; the account exists only once the
 * code comes back.
 */
export async function requestEmailCode(emailInput: string, signUp: SignUpDetails | null = null, passwordHash: string | null = null): Promise<CodeRequest> {
  const email = normaliseEmail(emailInput);
  if (!signUp && !(await isKnownEmail(email))) return { status: "sent" };

  const now = new Date();
  const db = await getDb();
  // One email a minute per address, so the form cannot be used to flood someone's inbox.
  const recent = await db.collection<SignInCode>("signin_codes").findOne({ _id: email }, { projection: { createdAt: 1 } });
  if (recent && now.getTime() - new Date(recent.createdAt).getTime() < RESEND_AFTER_MS) return { status: "sent" };

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");

  await db.collection<SignInCode>("signin_codes").updateOne(
    { _id: email },
    {
      $set: {
        email,
        codeHash: hashCode(email, code),
        attempts: 0,
        createdAt: now,
        expiresAt: new Date(now.getTime() + CODE_TTL_MINUTES * 60 * 1000),
        signUp,
        signUpPasswordHash: signUp ? passwordHash : null,
        signUpPhoneCheck: false,
      },
    },
    { upsert: true },
  );
  await db
    .collection("signin_codes")
    .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "expiresAt_ttl" })
    .catch(() => undefined);

  const message = codeEmail(code, Boolean(signUp));
  if (await send(email, message.subject, message.text, message.html)) return { status: "sent" };

  if (process.env.NODE_ENV !== "production" && !isMailConfigured()) {
    console.info(`[shifain] no mailer configured; sign-in code for ${email}: ${code}`);
    return { status: "dev", code };
  }
  await db.collection<SignInCode>("signin_codes").deleteOne({ _id: email });
  // The team hears that mail is failing (once an hour at most), never which address it was.
  if (allowHit("alert:mail-failed", 1, 60 * 60_000)) {
    const { alertTeamPlain } = await import("./team-alerts");
    await alertTeamPlain("Sign-in emails are failing", [
      "A patient asked for a sign-in code and the email could not be sent.",
      isMailConfigured() ? "The mail provider refused or did not answer; check Resend." : "No mail provider is configured (RESEND_API_KEY).",
    ]).catch(() => undefined);
  }
  // Signing in, a known address gets the same answer as an unknown one, so the
  // form never tells anyone who is a patient here. Signing up is about the
  // visitor's own new account, so there the truth helps them more.
  return signUp ? { status: "mail-failed" } : { status: "sent" };
}

/** The sign-up waiting on this address's code: the whole mobile number, and whether a code went to it too. */
export async function pendingSignUp(emailInput: string): Promise<{ phone: string; phoneCheck: boolean } | null> {
  const record = await (await getDb()).collection<SignInCode>("signin_codes").findOne({ _id: normaliseEmail(emailInput) }, { projection: { signUp: 1, signUpPhoneCheck: 1, expiresAt: 1 } });
  if (!record?.signUp || new Date(record.expiresAt).getTime() < Date.now()) return null;
  return { phone: `${record.signUp.dial}${record.signUp.phone}`, phoneCheck: Boolean(record.signUpPhoneCheck) };
}

/** Notes that a code also went to the sign-up's mobile number: it must be entered too. */
export async function requirePhoneForSignUp(emailInput: string): Promise<void> {
  await (await getDb()).collection<SignInCode>("signin_codes").updateOne({ _id: normaliseEmail(emailInput), signUp: { $ne: null } } as never, { $set: { signUpPhoneCheck: true } });
}

/**
 * Checks a code. For a sign-up, this is when the account is created, with the
 * password chosen on the form; `phoneVerified` records that the mobile code
 * was checked too. Returns the email, or null.
 */
export async function verifyEmailCode(emailInput: string, code: string, options: { phoneVerified?: boolean } = {}): Promise<string | null> {
  const email = normaliseEmail(emailInput);
  const db = await getDb();
  const codes = db.collection<SignInCode>("signin_codes");

  const record = await codes.findOne({ _id: email });
  if (!record || new Date(record.expiresAt).getTime() < Date.now()) return null;

  if (record.attempts >= MAX_ATTEMPTS) {
    await codes.deleteOne({ _id: email });
    return null;
  }

  if (!safeEqual(record.codeHash, hashCode(email, code.replace(/\s/g, "")))) {
    await codes.updateOne({ _id: email }, { $inc: { attempts: 1 } });
    return null;
  }

  // One code, one sign-in.
  // A sign-up that also sent a mobile code needs that code checked first.
  if (record.signUp && record.signUpPhoneCheck && !options.phoneVerified) return null;
  await codes.deleteOne({ _id: email });
  if (record.signUp) await saveAccount(email, record.signUp, { passwordHash: record.signUpPasswordHash ?? null, phoneVerified: Boolean(options.phoneVerified) });
  return email;
}

/** Creates the account, or brings an existing one's details up to date; with the sign-up's password when one was chosen. */
async function saveAccount(email: string, details: SignUpDetails, extra: { passwordHash?: string | null; phoneVerified?: boolean } = {}): Promise<void> {
  const now = new Date().toISOString();
  const db = await getDb();
  const set: Partial<PatientAccount> = { ...details, email, updatedAt: now };
  if (extra.passwordHash) Object.assign(set, { passwordHash: extra.passwordHash, passwordSetAt: now });
  if (extra.phoneVerified) set.phoneVerifiedAt = now;
  await db.collection<PatientAccount>("patient_accounts").updateOne({ _id: email }, { $set: set, $setOnInsert: { createdAt: now } }, { upsert: true });
}

/** A patient signing in with Google has proved the address; give them an account if they have none. */
export async function ensureAccount(email: string, name: string, locale: string, from: { country?: string; phone?: string } = {}): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  const [firstName = "", ...rest] = name.trim().split(/\s+/);
  await db.collection<PatientAccount>("patient_accounts").updateOne(
    { _id: normaliseEmail(email) },
    {
      $setOnInsert: {
        email: normaliseEmail(email),
        firstName,
        lastName: rest.join(" "),
        country: from.country ?? "",
        dial: "",
        // A case keeps the number whole ("+998 90 …"); accountForPhone reads dial + phone together.
        phone: from.phone ?? "",
        locale,
        createdAt: now,
        updatedAt: now,
      },
    },
    { upsert: true },
  );
}

/** The key of an account that was opened with a mobile number and no proved email. */
export const phoneAccountId = (digits: string) => `tel:${normalisePhone(digits)}`;

/**
 * The account of a patient who proved their mobile number by a code. An email
 * they typed is not proof of that inbox, so it never becomes the account's
 * key here: whoever owns it could otherwise find their account taken.
 * Returns whether the number already had an account; that account keeps its
 * own details, and its password if it has one.
 */
export async function ensurePhoneAccount(digits: string, details: { name: string; country: string; locale: string }, passwordHash: string | null): Promise<{ existing: boolean }> {
  const now = new Date().toISOString();
  const accounts = (await getDb()).collection<PatientAccount>("patient_accounts");
  const password = passwordHash ? { passwordHash, passwordSetAt: now } : {};
  const known = await accountForPhone(digits);
  if (known) {
    await accounts.updateOne({ _id: known._id }, { $set: { phoneVerifiedAt: now, updatedAt: now, ...(known.passwordHash ? {} : password) } });
    return { existing: true };
  }
  const [firstName = "", ...rest] = details.name.trim().split(/\s+/);
  await accounts.updateOne(
    { _id: phoneAccountId(digits) },
    {
      $set: { phoneVerifiedAt: now, updatedAt: now, ...password },
      // accountForPhone reads dial and phone together, so the whole number may stand in one of them.
      $setOnInsert: { email: "", firstName, lastName: rest.join(" "), country: details.country, dial: "", phone: normalisePhone(digits), locale: details.locale, createdAt: now },
    },
    { upsert: true },
  );
  return { existing: false };
}

/** Signs in to an account by the key it is kept under: a proved email, or a proved mobile number. */
export async function startAccountSession(account: Pick<PatientAccount, "_id">, options: SessionOptions = {}): Promise<void> {
  if (account._id.startsWith("tel:")) await startPatientSession(account._id.slice(4), options);
  else await startPatientEmailSession(account._id, options);
}

export async function startPatientEmailSession(email: string, options: SessionOptions = {}): Promise<void> {
  await setSession(`e:${normaliseEmail(email)}`, options);
}

/** The signed-in patient, by whichever route they used. */
export type PatientIdentity = { kind: "phone"; digits: string } | { kind: "email"; email: string };

export async function currentPatient(): Promise<PatientIdentity | null> {
  const jar = await cookies();
  const token = jar.get(PATIENT_COOKIE)?.value;
  if (!token) return null;

  const identity = readToken(token);
  if (!identity) return null;
  // A session started before "sign out on all devices" (or a password change) has ended.
  const before = await revokedBefore(subjectOf(identity));
  if (before && startedAt(jar.get(VERIFIED_COOKIE)?.value, subjectOf(identity)) < before) return null;
  return identity;
}

const subjectOf = (identity: PatientIdentity) => (identity.kind === "email" ? `e:${identity.email}` : identity.digits);

/** When this browser's session began, from the signed proof set with it; 0 if unknown. */
function startedAt(proof: string | undefined, subject: string): number {
  if (!proof) return 0;
  const at = proof.indexOf(".");
  const when = Number(proof.slice(0, at));
  return Number.isFinite(when) && safeEqual(proof.slice(at + 1), sign(`verified:${subject}:${when}`)) ? when : 0;
}

type Revocation = { _id: string; before: number };

/** Sessions for this person started before this moment no longer count. Read once per request. */
const revokedBefore = cache(async (subject: string): Promise<number | null> => {
  if (!isDatabaseConfigured()) return null;
  const db = await getDb().catch(() => null);
  const row = await db?.collection<Revocation>("session_revocations").findOne({ _id: subject }).catch(() => null);
  return row?.before ?? null;
});

/**
 * Ends every session this person has, on every device. The browser that asked
 * is signed in again straight away when `keepThisOne` is set (after a password
 * change), so only the others are signed out.
 */
export async function revokeOtherSessions(identity: PatientIdentity, keepThisOne: boolean): Promise<void> {
  const subject = subjectOf(identity);
  const db = await getDb();
  await db.collection<Revocation>("session_revocations").updateOne({ _id: subject }, { $set: { before: Date.now() } }, { upsert: true });
  if (keepThisOne) {
    // A new session, a millisecond later than the cut-off.
    await new Promise((resolve) => setTimeout(resolve, 2));
    await setSession(subject, { remember: true });
  } else {
    await endPatientSession();
  }
}

/**
 * Reads "<subject>.<expires>.<signature>". The subject of an email session is
 * the address itself, which has dots of its own ("name@gmail.com"), so the
 * token is split from the right: the last two dots are ours.
 */
function readToken(token: string): PatientIdentity | null {
  const signatureAt = token.lastIndexOf(".");
  const expiresAt = token.lastIndexOf(".", signatureAt - 1);
  if (signatureAt <= 0 || expiresAt <= 0) return null;
  const subject = token.slice(0, expiresAt);
  const expires = token.slice(expiresAt + 1, signatureAt);
  const signature = token.slice(signatureAt + 1);
  if (!safeEqual(signature, signSession(`${subject}.${expires}`))) return null;
  if (!(Number(expires) > Date.now())) return null;

  return subject.startsWith("e:")
    ? { kind: "email", email: subject.slice(2) }
    : { kind: "phone", digits: subject };
}
