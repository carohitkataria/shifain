import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Card, Chip, Notice, PageHead, field, label, primary, secondary } from "@/components/hospital-portal/ui";
import { portalData } from "@/lib/hospital-portal-session";
import { hospitalInScope } from "@/lib/hospital-work";
import { accreditationLabels } from "@/lib/catalogue";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";
import { portalChangeRequestAction, portalProfileAction } from "../../actions";

export const dynamic = "force-dynamic";

const OK: Record<string, string> = {
  profile: "Contact details saved. Shifain has been told.",
  request: "Request sent. A Shifain coordinator will make the change and confirm with you.",
};
const ERR: Record<string, string> = {
  email: "That international desk email does not look right.",
  request: "Write what should change (and try again later if you have sent many requests).",
};

export default async function HospitalProfilePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ h?: string; ok?: string; err?: string }> }) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const query = await searchParams;
  const { user, scope } = await portalData(locale);
  const base = `/${locale}/portal/hospital`;
  const selected = query.h && scope.ids.includes(query.h) ? query.h : scope.ids[0];
  const hospital = selected ? await hospitalInScope(scope, selected) : null;

  if (!hospital) {
    return (
      <>
        <PageHead title="Profile & contacts" />
        <p className="text-sm text-ink-soft">This login is not linked to a hospital yet. Your Shifain coordinator will set it up.</p>
      </>
    );
  }
  const desk = hospital.internationalDesk;
  const listed = hospital.publication?.state === "published";
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="hospitalId" value={hospital._id} />
    </>
  );

  return (
    <>
      <PageHead title="Profile & contacts" lead="How Shifain reaches your hospital, and how patients see it. Contact details you change here take effect at once; changes to what patients read go through a Shifain coordinator." />

      {query.ok && OK[query.ok] ? <Notice tone="ok">{OK[query.ok]}</Notice> : null}
      {query.err && ERR[query.err] ? <Notice tone="error">{ERR[query.err]}</Notice> : null}

      {scope.hospitals.length > 1 ? (
        <form action={`${base}/profile`} className="mb-6 flex flex-wrap items-end gap-2">
          <label className="min-w-0 flex-1 sm:max-w-md">
            <span className={label}>Hospital</span>
            <select name="h" defaultValue={hospital._id} className={field}>
              {scope.hospitals.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.name}, {item.city}
                </option>
              ))}
            </select>
          </label>
          <button className={secondary}>Open</button>
        </form>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card title="Contact & international desk" id="contacts">
          <form action={portalProfileAction} className="grid gap-4 sm:grid-cols-2">
            {hidden}
            <label className="sm:col-span-2">
              <span className={label}>Address</span>
              <input name="address" defaultValue={hospital.address ?? ""} autoComplete="street-address" className={field} />
            </label>
            <label>
              <span className={label}>PIN code</span>
              <input name="pincode" inputMode="numeric" defaultValue={hospital.pincode ?? ""} autoComplete="postal-code" className={field} />
            </label>
            <label>
              <span className={label}>Main phone</span>
              <input name="phone" type="tel" defaultValue={hospital.phone ?? ""} className={field} />
            </label>
            <label>
              <span className={label}>24×7 emergency</span>
              <input name="emergencyPhone" type="tel" defaultValue={hospital.emergencyPhone ?? ""} className={field} />
            </label>
            <div className="sm:col-span-2 border-t border-line pt-4">
              <p className="text-sm font-bold text-ink">International patient desk</p>
              <p className="mt-0.5 text-sm text-ink-soft">Case files and visa-letter requests are emailed here, as well as appearing in this portal.</p>
            </div>
            <label>
              <span className={label}>Contact person</span>
              <input name="deskName" defaultValue={desk?.contactName ?? ""} autoComplete="name" className={field} />
            </label>
            <label>
              <span className={label}>Desk phone</span>
              <input name="deskPhone" type="tel" defaultValue={desk?.phone ?? ""} className={field} />
            </label>
            <label className="sm:col-span-2">
              <span className={label}>Desk email</span>
              <input name="deskEmail" type="email" defaultValue={desk?.email ?? ""} autoComplete="email" className={field} />
            </label>
            <div className="sm:col-span-2">
              <button className={primary}>Save contact details</button>
            </div>
          </form>
        </Card>

        <div className="space-y-6">
          <Card title="On Shifain">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-extrabold text-ink">{hospital.name}</p>
              <Chip tone={listed ? "leaf" : "muted"}>{listed ? "Listed" : "Not yet listed"}</Chip>
            </div>
            <dl className="mt-3 grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2 text-sm">
              <dt className="font-semibold text-ink-muted">City</dt>
              <dd className="text-ink">{[hospital.city, hospital.state].filter(Boolean).join(", ")}</dd>
              <dt className="font-semibold text-ink-muted">Specialties</dt>
              <dd className="text-ink">{hospital.specialtyCodes?.length ?? 0}</dd>
              <dt className="font-semibold text-ink-muted">Accreditations</dt>
              <dd className="text-ink">{accreditationLabels(hospital).join(", ") || "None on record"}</dd>
              {hospital.beds ? (
                <>
                  <dt className="font-semibold text-ink-muted">Beds</dt>
                  <dd className="text-ink">{hospital.beds}</dd>
                </>
              ) : null}
            </dl>
            {listed ? (
              <Link href={`/${locale}/hospitals/${encodeURIComponent(hospital._id)}`} className={`${secondary} mt-4`}>
                View your public page <ExternalLink aria-hidden="true" className="h-4 w-4" />
              </Link>
            ) : null}
          </Card>

          <Card title="Request a change" id="change">
            <form action={portalChangeRequestAction} className="space-y-3">
              {hidden}
              <label className="block">
                <span className={label}>What should change?</span>
                <textarea name="request" rows={5} required placeholder="New specialty, accreditation renewal, updated photos, a doctor who has joined or left…" className={field} />
              </label>
              <p className="text-xs text-ink-muted">Sent to Shifain as {user.name}. Attach documents by replying to the coordinator&apos;s email.</p>
              <button className={primary}>Send request</button>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
