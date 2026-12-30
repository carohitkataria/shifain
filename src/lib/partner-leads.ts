import "server-only";
import { getDb, readOr } from "./db";
import { countryOfNumber } from "./phone-channel-rules";
import { partnerContacts, partnerLeadKey, type FileReading, type PartnerContact } from "./case-reader-rules";

/**
 * Doctors, laboratories and clinics whose name or number is printed on the
 * reports patients send: people Shifain may want as partners. Kept for the
 * team only. A record says nothing about any patient, not even which case it
 * came from, and nothing is ever sent to these contacts automatically.
 */
export const PARTNER_LEAD_STATUSES = ["new", "contacted", "partner", "not-interested"] as const;
export type PartnerLeadStatus = (typeof PARTNER_LEAD_STATUSES)[number];
export type PartnerLead = PartnerContact & {
  _id: string;
  country: string | null;
  /** On how many reports they appeared. */
  seen: number;
  status: PartnerLeadStatus;
  createdAt: string;
  lastSeenAt: string;
};

export async function recordPartnerLeads(readings: FileReading[]): Promise<number> {
  const contacts = partnerContacts(readings);
  if (!contacts.length) return 0;
  const leads = (await getDb()).collection<PartnerLead>("partner_leads");
  const now = new Date().toISOString();
  for (const contact of contacts) {
    const { kind, name, phone, city } = contact;
    await leads.updateOne(
      { _id: partnerLeadKey(contact) },
      { $set: { lastSeenAt: now, ...(city ? { city } : {}) }, $inc: { seen: 1 }, $setOnInsert: { kind, name, phone, country: phone ? countryOfNumber(phone) : null, status: "new", createdAt: now, ...(city ? {} : { city: "" }) } },
      { upsert: true },
    );
  }
  return contacts.length;
}

export const listPartnerLeads = () => readOr<PartnerLead[]>([], (db) => db.collection<PartnerLead>("partner_leads").find({}).sort({ seen: -1, lastSeenAt: -1 }).limit(300).toArray());

export async function setPartnerLeadStatus(id: string, status: PartnerLeadStatus): Promise<void> {
  await (await getDb()).collection<PartnerLead>("partner_leads").updateOne({ _id: id }, { $set: { status } });
}

export async function deletePartnerLead(id: string): Promise<void> {
  await (await getDb()).collection<PartnerLead>("partner_leads").deleteOne({ _id: id });
}
