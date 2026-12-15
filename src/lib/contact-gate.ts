import "server-only";
import { cookies } from "next/headers";
import { accountForPhone, currentPatient, getPatientAccount, type PatientAccount, type PatientIdentity } from "./patient-auth";
import { casesForEmail, casesForPhone, type PatientCase } from "./cases";
import { mayOpenFor, type KnownContact } from "./access-rules";

/**
 * A new case for a phone or email that already belongs to someone opens only
 * for that someone, signed in. Anyone else's request is kept as a draft case,
 * its reference in a short-lived cookie, and the browser is sent to sign in
 * or confirm a code; the portal then opens the draft (api/case/activate).
 */

/** The draft this browser is waiting to open, for one day. */
export const DRAFT_COOKIE = "shifain_draft";
const DRAFT_MAX_AGE = 60 * 60 * 24;

const accountHolder = (account: PatientAccount): KnownContact => ({ emails: [account.email, account._id], phones: [`${account.dial ?? ""}${account.phone ?? ""}`] });
const caseHolder = (record: PatientCase): KnownContact => ({ emails: [record.patient.email, record.accountEmail], phones: [record.patient.phone] });

/** Every account and earlier case (drafts aside) that already holds this phone or email. */
export async function knownHolders(patient: { phone: string; email: string | null }): Promise<KnownContact[]> {
  const [byPhoneAccount, byEmailAccount, byPhoneCases, byEmailCases] = await Promise.all([
    patient.phone ? accountForPhone(patient.phone) : null,
    patient.email ? getPatientAccount(patient.email) : null,
    patient.phone ? casesForPhone(patient.phone, 5) : [],
    patient.email ? casesForEmail(patient.email, 5) : [],
  ]);
  return [
    ...[byPhoneAccount, byEmailAccount].filter((item): item is PatientAccount => Boolean(item)).map(accountHolder),
    ...[...byPhoneCases, ...byEmailCases].map(caseHolder),
  ];
}

/** Whether a case may open now for these details: free details, or the signed-in patient's own. */
export async function mayOpenCaseNow(patient: { phone: string; email: string | null }): Promise<{ open: boolean; identity: PatientIdentity | null }> {
  const identity = await currentPatient().catch(() => null);
  const holders = await knownHolders(patient);
  return { open: mayOpenFor(identity, holders), identity };
}

export function draftCookie(reference: string) {
  return {
    name: DRAFT_COOKIE,
    value: reference,
    options: { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: DRAFT_MAX_AGE },
  };
}

/** The draft this browser is waiting to open, if any. */
export async function waitingDraft(): Promise<string | null> {
  const value = (await cookies()).get(DRAFT_COOKIE)?.value ?? "";
  return /^[A-Z0-9-]{5,40}$/.test(value) ? value : null;
}
