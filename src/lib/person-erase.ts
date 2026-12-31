import "server-only";
import { getDb } from "./db";
import { audit } from "./audit";
import { purgeCases } from "./case-purge";
import { chatHandle } from "./ops-links";
import { normalisePhone, phoneAccountId } from "./patient-auth";
import { stopWhatsApp } from "./whatsapp-consent";

/**
 * A deletion request: everything that identifies one person, found by their
 * mobile number and/or email, deleted in one go from the console (Settings →
 * Database). What it does is what the public data-deletion page promises:
 *
 * - Their cases, with uploaded reports, messages, appointments and codes
 *   (case-purge.ts). A referral already on a hospital payout stays, for the
 *   fee and tax records, without the patient's name or case.
 * - Their patient account and any sign-in codes.
 * - Leads with their number or email, and the desk's notes on them.
 * - Website chats with the assistant that hold their number or email, with
 *   their uploaded files.
 * - Telegram: the contact, the conversation with our bot, its uploaded files
 *   and its messages.
 * - A doctor's partner application with that email or number.
 * - WhatsApp is stopped for the number: the record left has no number in it
 *   (a keyed hash), only so that we never message it again.
 *
 * The sign-in and actions log keeps one line saying a deletion was done (no
 * name, number or email) for a year; old backup files hold copies until they
 * are replaced, as the page says.
 */
export type ErasureCount = { cases: number; reports: number; messages: number; accounts: number; leads: number; chats: number; telegram: number; applications: number; whatsappStopped: boolean };

const tail = (digits: string) => digits.slice(-9);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function erasePerson(input: { phone?: string; email?: string }, by = "admin"): Promise<ErasureCount | null> {
  const digits = normalisePhone(input.phone ?? "");
  const phone = digits.length >= 8 ? digits : null;
  const email = EMAIL.test((input.email ?? "").trim()) ? input.email!.trim().toLowerCase() : null;
  if (!phone && !email) return null;

  const db = await getDb();
  const samePhone = (value: unknown) => Boolean(phone && typeof value === "string" && normalisePhone(value).length >= 8 && tail(normalisePhone(value)) === tail(phone));
  const byPhone = (field: string) => (phone ? [{ [field]: { $regex: `${phone.slice(-4)}$` } }] : []);
  const sameEmail = (value: unknown) => Boolean(email && typeof value === "string" && value.trim().toLowerCase() === email);

  // Cases: a number is stored as typed, so candidates by its last digits, then compared in full.
  type CaseRow = { _id: string; patient: { phone?: string; email?: string | null } };
  const caseRows = await db
    .collection<CaseRow>("cases")
    .find({ $or: [...byPhone("patient.phone"), ...(email ? [{ "patient.email": email }] : [])] }, { projection: { "patient.phone": 1, "patient.email": 1 } })
    .limit(500)
    .toArray();
  const references = caseRows.filter((row) => samePhone(row.patient.phone) || sameEmail(row.patient.email)).map((row) => row._id);
  const purged = references.length ? await purgeCases({ references }, by) : null;

  // The patient account: by email, by the number it was made with, or a number-only account.
  type AccountRow = { _id: string; email?: string; dial?: string; phone?: string };
  const accountRows = await db
    .collection<AccountRow>("patient_accounts")
    .find({ $or: [...(email ? [{ _id: email }, { email }] : []), ...byPhone("phone"), ...(phone ? [{ _id: phoneAccountId(phone) }] : [])] }, { projection: { email: 1, dial: 1, phone: 1 } })
    .limit(50)
    .toArray();
  const accounts = accountRows.filter((row) => sameEmail(row._id) || sameEmail(row.email) || samePhone(`${row.dial ?? ""}${row.phone ?? ""}`) || samePhone(row.phone) || (phone && row._id === phoneAccountId(phone)));
  const accountEmails = accounts.map((row) => row.email ?? row._id).filter((value) => value.includes("@"));
  const accountsDeleted = accounts.length ? (await db.collection<AccountRow>("patient_accounts").deleteMany({ _id: { $in: accounts.map((row) => row._id) } })).deletedCount : 0;
  await Promise.all([
    db.collection<{ _id: string }>("signin_codes").deleteMany({ _id: { $in: [...new Set([...(email ? [email] : []), ...accountEmails])] } }),
    phone ? db.collection<{ _id: string }>("phone_codes").deleteMany({ _id: phone }) : null,
  ]);

  // Leads, and the desk's notes on them.
  type LeadRow = { _id: string; phone: string | null; email: string | null };
  const leadRows = await db
    .collection<LeadRow>("leads")
    .find({ $or: [...byPhone("phone"), ...(email ? [{ email }] : [])] }, { projection: { phone: 1, email: 1 } })
    .limit(200)
    .toArray();
  const leads = leadRows.filter((row) => samePhone(row.phone) || sameEmail(row.email)).map((row) => row._id);
  if (leads.length) {
    await db.collection<LeadRow>("leads").deleteMany({ _id: { $in: leads } });
    await db.collection<{ _id: string }>("desk_enquiries").deleteMany({ _id: { $in: leads.map((id) => `lead:${id}`) } });
  }

  // Telegram: the contact, the bot conversation, its files and its messages.
  type ContactRow = { _id: string; phone: string | null; telegramUserId: number; telegramChatId: number };
  const contactRows = phone
    ? await db.collection<ContactRow>("telegram_contacts").find({ phone: { $regex: `${phone.slice(-4)}$` } }, { projection: { phone: 1, telegramUserId: 1, telegramChatId: 1 } }).limit(20).toArray()
    : [];
  const contacts = contactRows.filter((row) => samePhone(row.phone));
  if (contacts.length) {
    const users = contacts.map((row) => row.telegramUserId);
    const chats = contacts.map((row) => row.telegramChatId);
    await Promise.all([
      db.collection("conversation_intakes").deleteMany({ telegramUserId: { $in: users } }),
      db.collection("intake_files").deleteMany({ telegramUserId: { $in: users } }),
      db.collection("crm_messages").deleteMany({ telegramChatId: { $in: chats } }),
      db.collection<{ _id: string }>("desk_enquiries").deleteMany({ _id: { $in: chats.map((id) => `telegram:${id}`) } }),
      db.collection<ContactRow>("telegram_contacts").deleteMany({ _id: { $in: contacts.map((row) => row._id) } }),
    ]);
  }

  // Website chats: the conversation with the assistant, its files and the desk's notes on it.
  type ChatRow = { _id: string; fields?: { phone?: string | null; email?: string | null } };
  const chatRows = await db
    .collection<ChatRow>("web_intakes")
    .find({ $or: [...byPhone("fields.phone"), ...(email ? [{ "fields.email": email }] : [])] }, { projection: { "fields.phone": 1, "fields.email": 1 } })
    .limit(200)
    .toArray();
  const chats = chatRows.filter((row) => samePhone(row.fields?.phone) || sameEmail(row.fields?.email)).map((row) => row._id);
  if (chats.length) {
    await Promise.all([
      db.collection<ChatRow>("web_intakes").deleteMany({ _id: { $in: chats } }),
      db.collection("web_intake_files").deleteMany({ sessionId: { $in: chats } }),
      db.collection<{ _id: string }>("desk_enquiries").deleteMany({ _id: { $in: chats.map((id) => `web:${chatHandle(id)}`) } }),
    ]);
  }

  // A doctor's application to partner with us.
  type ApplicationRow = { _id: string; email: string; phone: string | null };
  const applicationRows = await db
    .collection<ApplicationRow>("partner_applications")
    .find({ $or: [...byPhone("phone"), ...(email ? [{ email }] : [])] }, { projection: { email: 1, phone: 1 } })
    .limit(20)
    .toArray();
  const applications = applicationRows.filter((row) => samePhone(row.phone) || sameEmail(row.email)).map((row) => row._id);
  if (applications.length) await db.collection<ApplicationRow>("partner_applications").deleteMany({ _id: { $in: applications } });

  const whatsappStopped = phone ? await stopWhatsApp(phone, "deletion").catch(() => false) : false;

  const count: ErasureCount = {
    cases: purged?.cases ?? 0,
    reports: purged?.reports ?? 0,
    messages: purged?.messages ?? 0,
    accounts: accountsDeleted,
    leads: leads.length,
    chats: chats.length,
    telegram: contacts.length,
    applications: applications.length,
    whatsappStopped,
  };
  // Who did a deletion and when; never whose data it was.
  await audit({ session: `admin:${by}`.slice(0, 60), method: "action:delete-person", reference: `cases ${count.cases}, accounts ${count.accounts}`, result: "ok", ip: null });
  return count;
}

export function erasureSummary(count: ErasureCount | null): string {
  if (!count) return "Nothing deleted: give a full mobile number (with country code) or an email address.";
  const parts: [number, string][] = [
    [count.cases, "case"],
    [count.reports, "report"],
    [count.messages, "message"],
    [count.accounts, "patient account"],
    [count.leads, "lead"],
    [count.chats, "website chat"],
    [count.telegram, "Telegram contact"],
    [count.applications, "partner application"],
  ];
  const listed = parts.filter(([n]) => n > 0).map(([n, word]) => `${n} ${word}${n === 1 ? "" : "s"}`);
  const found = listed.length ? `Deleted ${listed.join(", ")}.` : "Nothing found for these details.";
  return `${found}${count.whatsappStopped ? " WhatsApp is stopped for the number." : ""} Remember: replace old backup files that hold this person's data.`;
}
