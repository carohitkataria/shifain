import "server-only";
import { cookies } from "next/headers";

/**
 * The email address or phone number a one-time code was just sent to, kept
 * between "send the code" and "type the code" in a short-lived cookie rather
 * than in the URL: a URL lands in browser history, server logs and Referer
 * headers, and an address in it identifies a patient.
 */
const COOKIE = "shifain_pending_signin";
const MAX_AGE_SECONDS = 15 * 60;

export type PendingContact = { email?: string; phone?: string };

export async function setPendingContact(contact: PendingContact): Promise<void> {
  const value = Buffer.from(JSON.stringify(contact)).toString("base64url");
  (await cookies()).set(COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function readPendingContact(): Promise<PendingContact> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as PendingContact;
    return {
      email: typeof parsed.email === "string" ? parsed.email.slice(0, 200) : undefined,
      phone: typeof parsed.phone === "string" ? parsed.phone.slice(0, 30) : undefined,
    };
  } catch {
    return {};
  }
}

export async function clearPendingContact(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
