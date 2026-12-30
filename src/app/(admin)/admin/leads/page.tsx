import type { Filter } from "mongodb";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CIcon } from "@/components/console/CIcon";
import { FChip } from "@/components/console/ui";
import { AdminShell } from "@/components/admin/AdminShell";
import { Card, Empty, NotConfigured, Saved, Stage, Warn, adminField, adminLabel } from "@/components/admin/Panel";
import { isAuthenticated } from "@/lib/auth";
import { isDatabaseConfigured, readOr } from "@/lib/db";
import { COUNTRIES } from "@/lib/countries";
import type { PatientCase } from "@/lib/cases";
import { PARTNER_LEAD_STATUSES, listPartnerLeads } from "@/lib/partner-leads";
import { listPartners, type Lead, type LeadStatus } from "@/lib/partners";
import { deleteLeadAction, partnerLeadAction, saveLeadAction } from "../partners/actions";

export const dynamic = "force-dynamic";

const STATUSES: LeadStatus[] = ["new", "contacted", "qualified", "converted", "lost"];
const SOURCES = ["phone", "whatsapp", "email", "partner", "walk-in", "other"] as const;

const TONE: Record<LeadStatus, "busy" | "warn" | "good" | "quiet" | "bad"> = {
  new: "busy",
  contacted: "warn",
  qualified: "warn",
  converted: "good",
  lost: "quiet",
};

const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; status?: string }>;
}) {
  if (!(await isAuthenticated())) redirect("/admin/login");
  const { saved, error, status } = await searchParams;

  const filter: Filter<Lead> =
    status && STATUSES.includes(status as LeadStatus) ? { status: status as LeadStatus } : {};

  const [leads, partners, contacts, unfinished] = await Promise.all([
    readOr<Lead[]>([], (db) =>
      db.collection<Lead>("leads").find(filter).sort({ createdAt: -1 }).limit(300).toArray(),
    ),
    listPartners(),
    listPartnerLeads(),
    // Uploads left before the end: the patient agreed to be contacted, so they are leads too.
    readOr<PatientCase[]>([], (db) =>
      db
        .collection<PatientCase>("cases")
        .find({ status: "draft", intake: { $ne: null }, consentAt: { $ne: null } } as Filter<PatientCase>, { projection: { patient: 1, createdAt: 1, reports: 1, consentAt: 1, "intake.helper": 1 } })
        .sort({ createdAt: -1 })
        .limit(100)
        .toArray(),
    ),
  ]);

  const open = leads.filter((lead) => lead.status === "new" || lead.status === "contacted").length;

  return (
    <AdminShell
      title="Leads"
    >
      {!isDatabaseConfigured() && <NotConfigured />}
      {saved ? <Saved what={saved === "deleted" ? "lead removed" : undefined} /> : null}
      {error === "name" ? <Warn>A lead needs at least a name.</Warn> : null}

      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <FChip label="All" href="/admin/leads" on={!status} />
        {STATUSES.map((value) => (
          <FChip key={value} label={value[0].toUpperCase() + value.slice(1)} href={`/admin/leads?status=${value}`} on={status === value} />
        ))}
      </div>

      <div className="space-y-3">
        {unfinished.length ? (
          <Card title={`Unfinished cases (${unfinished.length})`} hint="They uploaded reports and agreed to be contacted, but did not finish. Opened cases leave this list by themselves.">
            <ul className="divide-y divide-line text-sm">
              {unfinished.map((draft) => (
                <li key={draft._id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <b className="text-ink">{draft.patient.name || "Name not read yet"}</b>
                    <small className="block text-ink-soft">
                      {[draft.patient.phone || "no number yet", draft.patient.email, draft.patient.country, `${draft.reports?.length ?? 0} files`, when(draft.createdAt)].filter(Boolean).join(" · ")}
                    </small>
                  </span>
                  <Link href={`/admin/leads?d=case&ref=${draft._id}&tab=summary`} className="font-bold text-brand">
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}

        <Card title={`Doctors, labs and clinics from reports (${contacts.length})`} hint="Names and numbers printed on the reports patients send, as possible partners. No patient is linked to them, and nothing is sent to them automatically. Do not mention any patient when you call.">
          <div id="partners" className="scroll-mt-24">
            {contacts.length ? (
              <ul className="divide-y divide-line text-sm">
                {contacts.map((contact) => (
                  <li key={contact._id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0">
                      <b className="text-ink">{contact.name || contact.phone}</b>
                      <small className="block text-ink-soft">
                        {[contact.kind, contact.phone, contact.city, contact.country, `on ${contact.seen} report${contact.seen === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
                      </small>
                    </span>
                    <form action={partnerLeadAction} className="flex items-center gap-2">
                      <input type="hidden" name="id" value={contact._id} />
                      <select name="status" defaultValue={contact.status} aria-label="Where it stands" className={`${adminField} !w-auto`}>
                        {PARTNER_LEAD_STATUSES.map((value) => (
                          <option key={value}>{value}</option>
                        ))}
                      </select>
                      <button className="btn btn-secondary">Save</button>
                      <button name="remove" value="1" className="text-sm font-bold text-red-600">
                        Remove
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>None yet. They appear as patients upload reports.</Empty>
            )}
          </div>
        </Card>

        {/* The people to call come first; the form opens when it is needed. */}
        <details className="card !rounded-xl" open={leads.length === 0 && !status}>
          <summary className="flex min-h-10 cursor-pointer items-center gap-2 px-4 text-sm font-bold text-brand">
            <CIcon name="user-plus" size={17} />
            Record a lead
          </summary>
          <form action={saveLeadAction} className="grid gap-3 px-4 pb-4 pt-1 sm:grid-cols-2 lg:grid-cols-4">
            <label>
              <span className={adminLabel}>Name</span>
              <input name="name" required className={adminField} />
            </label>

            <label>
              <span className={adminLabel}>Phone</span>
              <input name="phone" type="tel" className={adminField} />
            </label>

            <label>
              <span className={adminLabel}>Email</span>
              <input name="email" type="email" className={adminField} />
            </label>

            <label>
              <span className={adminLabel}>Country</span>
              <input name="country" list="lead-countries" className={adminField} />
              <datalist id="lead-countries">
                {COUNTRIES.map((country) => (
                  <option key={country.code} value={country.name} />
                ))}
              </datalist>
            </label>

            <label className="sm:col-span-2">
              <span className={adminLabel}>What they need</span>
              <textarea name="need" rows={2} className={adminField} />
            </label>

            <label>
              <span className={adminLabel}>How they reached us</span>
              <select name="source" defaultValue="phone" className={adminField}>
                {SOURCES.map((source) => (
                  <option key={source} value={source}>
                    {source}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className={adminLabel}>Introduced by (optional)</span>
              <select name="partnerUserId" defaultValue="" className={adminField}>
                <option value="">Nobody — they came to us</option>
                {partners.map((partner) => (
                  <option key={partner._id} value={partner._id}>
                    {partner.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="sm:col-span-2">
              <button type="submit" className="btn btn-primary text-sm">
                Save lead
              </button>
            </div>
          </form>
        </details>

        {leads.length === 0 ? (
          <Empty>No leads recorded yet.</Empty>
        ) : (
          <ul className="space-y-2">
            {leads.map((lead) => (
              <li key={lead._id} className="card !rounded-xl px-4 py-3">
                <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="font-extrabold text-ink">{lead.name}</p>
                    <p className="mt-0.5 text-sm text-ink-soft">
                      {[lead.phone, lead.email, lead.country].filter(Boolean).join(" · ") ||
                        "No contact details"}
                    </p>
                    {lead.need ? (
                      <p className="mt-1 text-sm leading-relaxed text-ink-soft">{lead.need}</p>
                    ) : null}
                    <p className="mt-1 text-sm text-ink-soft">
                      via {lead.source} · {when(lead.createdAt)}
                      {lead.caseReference ? (
                        <>
                          {" · "}
                          <span className="font-mono">{lead.caseReference}</span>
                        </>
                      ) : null}
                    </p>
                  </div>
                  {lead.phone ? (
                    <a href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`} aria-label={`Call ${lead.name}`} title="Call" className="c-icon grid">
                      <CIcon name="phone" size={18} />
                    </a>
                  ) : null}
                  <Stage value={lead.status} tone={TONE[lead.status] ?? "quiet"} />
                </div>

                <details className="mt-1">
                  <summary className="cursor-pointer text-sm font-bold text-brand">Update</summary>
                  <form
                    action={saveLeadAction}
                    className="mt-4 grid gap-4 border-t border-line pt-4 sm:grid-cols-2"
                  >
                    <input type="hidden" name="id" value={lead._id} />
                    <input type="hidden" name="name" value={lead.name} />
                    <input type="hidden" name="phone" value={lead.phone ?? ""} />
                    <input type="hidden" name="email" value={lead.email ?? ""} />
                    <input type="hidden" name="country" value={lead.country ?? ""} />
                    <input type="hidden" name="need" value={lead.need ?? ""} />
                    <input type="hidden" name="source" value={lead.source} />
                    <input type="hidden" name="partnerUserId" value={lead.partnerUserId ?? ""} />

                    <label>
                      <span className={adminLabel}>Where it stands</span>
                      <select name="status" defaultValue={lead.status} className={adminField}>
                        {STATUSES.map((value) => (
                          <option key={value} value={value}>
                            {value}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label>
                      <span className={adminLabel}>Case reference, once they book</span>
                      <input
                        name="caseReference"
                        defaultValue={lead.caseReference ?? ""}
                        placeholder="UZ48213"
                        className={adminField}
                      />
                    </label>

                    <label className="sm:col-span-2">
                      <span className={adminLabel}>Note</span>
                      <textarea name="note" rows={2} defaultValue={lead.note ?? ""} className={adminField} />
                    </label>

                    <div className="flex flex-wrap gap-3 sm:col-span-2">
                      <button type="submit" className="btn btn-primary text-sm">
                        Save
                      </button>
                    </div>
                  </form>
                  <form action={deleteLeadAction} className="mt-3">
                    <input type="hidden" name="id" value={lead._id} />
                    <button type="submit" className="btn btn-secondary text-sm !text-red-600">
                      Delete this lead
                    </button>
                  </form>
                </details>
              </li>
            ))}
          </ul>
        )}
      </div>
    </AdminShell>
  );
}
