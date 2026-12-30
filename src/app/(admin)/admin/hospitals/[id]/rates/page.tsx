import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { Empty, Note, Pill, btn, field, label } from "@/components/console/ui";
import { isAuthenticated } from "@/lib/auth";
import { listSpecialties, type Disease } from "@/lib/catalogue";
import { loadHospitalOnboarding, type DoctorAtHospital } from "@/lib/onboarding";
import { allDiseases, ratesForHospital } from "@/lib/pricing";
import { resolvePrice, type HospitalRate } from "@/lib/pricing-rules";
import { deleteRateAction, saveRateAction } from "./actions";

export const dynamic = "force-dynamic";

function RateForm({ hospitalId, rate, diseases, doctors }: { hospitalId: string; rate?: HospitalRate; diseases: Disease[]; doctors: DoctorAtHospital[] }) {
  return (
    <form action={saveRateAction} className="grid gap-x-3 sm:grid-cols-6">
      <input type="hidden" name="hospitalId" value={hospitalId} />
      {rate ? <input type="hidden" name="id" value={rate._id} /> : null}
      <label className={`${label} sm:col-span-2`}>
        Disease
        <select name="diseaseCode" required defaultValue={rate?.diseaseCode ?? ""} className={field}>
          <option value="" disabled>
            Choose…
          </option>
          {diseases.map((disease) => (
            <option key={disease._id} value={disease._id}>
              {disease.name.en}
            </option>
          ))}
        </select>
      </label>
      <label className={`${label} sm:col-span-2`}>
        Doctor
        <select name="doctorId" defaultValue={rate?.doctorId ?? ""} className={field}>
          <option value="">Any doctor at this hospital</option>
          {doctors.map(({ doctor }) => (
            <option key={doctor._id} value={doctor._id}>
              {doctor.name}
            </option>
          ))}
        </select>
      </label>
      <label className={label}>
        Status
        <select name="active" defaultValue={rate?.active === false ? "off" : "on"} className={field}>
          <option value="on">Active</option>
          <option value="off">Hidden</option>
        </select>
      </label>
      <label className={label}>
        Currency
        <select name="currency" defaultValue={rate?.currency ?? "USD"} className={field}>
          <option value="USD">USD</option>
          <option value="INR">INR</option>
          <option value="EUR">EUR</option>
        </select>
      </label>
      <label className={label}>
        Price from
        <input name="priceMin" inputMode="numeric" defaultValue={rate?.priceMin ?? ""} className={field} />
      </label>
      <label className={label}>
        Price to
        <input name="priceMax" inputMode="numeric" defaultValue={rate?.priceMax ?? ""} className={field} />
      </label>
      <label className={label}>
        Days in hospital
        <input name="stayDays" inputMode="numeric" defaultValue={rate?.stayDays ?? ""} className={field} />
      </label>
      <label className={`${label} sm:col-span-2`}>
        What the price includes
        <input name="inclusions" defaultValue={rate?.inclusions ?? ""} placeholder="Surgery, 5 nights in a twin room, medicines in hospital" className={field} />
      </label>
      <label className="flex items-center gap-2 pb-3 text-[13px] font-semibold text-ink sm:col-span-5">
        <input type="checkbox" name="starred" value="on" defaultChecked={rate?.starred ?? false} className="h-4 w-4 accent-[var(--color-brand)]" />
        ★ Suggest this hospital first for this disease (if several are starred, the higher commission comes first)
      </label>
      <div className="flex items-end pb-3">
        <button className={btn.primary}>{rate ? "Save" : "Add"}</button>
      </div>
    </form>
  );
}

/**
 * A hospital's diseases and rates: which diseases it treats, which of its
 * doctors treat them, and at what price. A doctor's own rate is shown before
 * the hospital's, and the hospital's before the disease's general cost.
 */
export default async function HospitalRatesPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; error?: string }> }) {
  if (!(await isAuthenticated())) redirect("/admin/login");
  const { id: raw } = await params;
  const id = decodeURIComponent(raw);
  const query = await searchParams;
  const [data, diseases, rates, specialties] = await Promise.all([loadHospitalOnboarding(id), allDiseases(), ratesForHospital(id), listSpecialties()]);
  if (!data) notFound();
  const { hospital, doctors } = data;
  const offered = new Set(hospital.specialtyCodes ?? []);
  // Diseases this hospital can take: one of its specialties treats them.
  const fitting = diseases.filter((disease) => [disease.primarySpecialtyCode, ...(disease.specialtyCodes ?? [])].some((code) => offered.has(code)));
  const diseaseName = new Map(diseases.map((disease) => [disease._id, disease.name.en]));
  const doctorName = new Map(doctors.map(({ doctor }) => [doctor._id, doctor.name]));
  const specialtyName = (code: string) => specialties.find((item) => item._id === code)?.name.en ?? code;
  const byDisease = new Map<string, HospitalRate[]>();
  for (const rate of rates) byDisease.set(rate.diseaseCode, [...(byDisease.get(rate.diseaseCode) ?? []), rate]);
  const money = (rate: HospitalRate) =>
    rate.priceMin === null && rate.priceMax === null
      ? "No price (general cost shown)"
      : `${rate.currency} ${(rate.priceMin ?? rate.priceMax)!.toLocaleString()}${rate.priceMax !== null && rate.priceMax !== rate.priceMin ? `–${rate.priceMax.toLocaleString()}` : ""}`;

  return (
    <AdminShell
      title={`${hospital.name}: diseases & rates`}
      subtitle={`Specialties: ${[...offered].map(specialtyName).join(", ") || "none yet"} · ${doctors.length} doctors linked`}
      action={
        <Link href={`/admin/hospitals/${encodeURIComponent(id)}`} className={btn.ghost}>
          Back to the hospital
        </Link>
      }
    >
      {query.saved ? <div className="mb-4"><Note tone="green" icon="check">{query.saved === "deleted" ? "Row removed." : "Saved."}</Note></div> : null}
      {query.error ? <div className="mb-4"><Note tone="red" icon="alert">{query.error}</Note></div> : null}
      {offered.size === 0 ? (
        <div className="mb-4">
          <Note tone="amber" icon="info">
            Add this hospital&apos;s specialties first (Onboarding → Specialties). Only diseases of those specialties can be mapped.
          </Note>
        </div>
      ) : null}

      <div className="mb-5 rounded-2xl border border-line bg-white p-4">
        <b className="mb-3 block text-[14px]">Add a disease, or a doctor&apos;s rate for one</b>
        <RateForm hospitalId={id} diseases={fitting} doctors={doctors} />
        <p className="text-[12px] text-ink-muted">
          Leave the doctor as &quot;Any doctor&quot; for the hospital&apos;s own price. Add another row with a doctor for that doctor&apos;s price. Leave the price empty to map the disease without a price: patients then see the disease&apos;s general cost.
        </p>
      </div>

      {rates.length === 0 ? <Empty>No diseases mapped to this hospital yet.</Empty> : null}
      <div className="flex flex-col gap-3">
        {[...byDisease.entries()].map(([code, rows]) => {
          const disease = diseases.find((item) => item._id === code) ?? null;
          const shown = resolvePrice(code, disease, rows, { hospitalId: id });
          return (
            <section key={code} className="rounded-2xl border border-line bg-white">
              <header className="flex flex-wrap items-center gap-2 border-b border-line p-4">
                <b className="flex-1 text-[14px]">{diseaseName.get(code) ?? code}</b>
                <Pill tone={shown.source === "hospital" ? "green" : shown.source === "general" ? "amber" : "grey"}>
                  {shown.source === "hospital" ? "Hospital price set" : shown.source === "general" ? "Uses the general cost" : "No price anywhere"}
                </Pill>
              </header>
              {rows.map((rate) => (
                <details key={rate._id} className="border-b border-line last:border-b-0">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1 text-[13px]">
                      <b>{rate.doctorId ? doctorName.get(rate.doctorId) ?? "A doctor no longer here" : "Any doctor at this hospital"}</b>
                      <small className="block text-ink-muted">
                        {money(rate)}
                        {rate.stayDays ? ` · ${rate.stayDays} days in hospital` : ""}
                        {rate.inclusions ? ` · ${rate.inclusions}` : ""}
                      </small>
                    </span>
                    {rate.starred ? <Pill tone="amber">★ Suggested first</Pill> : null}
                    <Pill tone={rate.active ? "green" : "grey"}>{rate.active ? "Active" : "Hidden"}</Pill>
                  </summary>
                  <div className="px-4 pb-4">
                    <RateForm hospitalId={id} rate={rate} diseases={fitting.some((item) => item._id === rate.diseaseCode) ? fitting : [...fitting, ...(disease ? [disease] : [])]} doctors={doctors} />
                    <form action={deleteRateAction} className="flex justify-end">
                      <input type="hidden" name="hospitalId" value={id} />
                      <input type="hidden" name="id" value={rate._id} />
                      <button className={`${btn.danger} ${btn.sm}`}>Remove</button>
                    </form>
                  </div>
                </details>
              ))}
            </section>
          );
        })}
      </div>
    </AdminShell>
  );
}
