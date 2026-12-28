import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { CIcon } from "@/components/console/CIcon";
import { Empty, Note, Pill, area, btn, field, label } from "@/components/console/ui";
import { isAuthenticated } from "@/lib/auth";
import { listSpecialties, type Disease } from "@/lib/catalogue";
import { allDiseases, hospitalCountByDisease } from "@/lib/pricing";
import { saveDiseaseAction } from "./actions";

export const dynamic = "force-dynamic";

const LANGS = [
  { key: "en", name: "English" },
  { key: "ru", name: "Russian" },
  { key: "uz", name: "Uzbek (Latin)" },
] as const;

function DiseaseForm({ disease, q }: { disease: Disease; q: string }) {
  const nights = disease.stay?.inpatientNights;
  const days = disease.stay?.daysInCountry;
  const cost = disease.generalCost;
  return (
    <form action={saveDiseaseAction} className="grid gap-x-4 sm:grid-cols-4">
      <input type="hidden" name="code" value={disease._id} />
      <input type="hidden" name="q" value={q} />
      {LANGS.map((lang) => (
        <label key={lang.key} className={`${label} sm:col-span-4`}>
          Description · {lang.name}
          <textarea name={`d_${lang.key}`} defaultValue={disease.description?.[lang.key] ?? ""} className={area} maxLength={2000} />
        </label>
      ))}
      <label className={label}>
        Nights in hospital · from
        <input name="nightsMin" inputMode="numeric" defaultValue={nights?.min ?? ""} className={field} />
      </label>
      <label className={label}>
        Nights in hospital · to
        <input name="nightsMax" inputMode="numeric" defaultValue={nights?.max ?? ""} className={field} />
      </label>
      <label className={label}>
        Days in India in all · from
        <input name="daysMin" inputMode="numeric" defaultValue={days?.min ?? ""} className={field} />
      </label>
      <label className={label}>
        Days in India in all · to
        <input name="daysMax" inputMode="numeric" defaultValue={days?.max ?? ""} className={field} />
      </label>
      <label className={label}>
        General cost · currency
        <select name="currency" defaultValue={cost?.currency ?? "USD"} className={field}>
          <option value="USD">USD</option>
          <option value="INR">INR</option>
          <option value="EUR">EUR</option>
        </select>
      </label>
      <label className={label}>
        General cost · from
        <input name="costMin" inputMode="numeric" defaultValue={cost?.min ?? ""} className={field} />
      </label>
      <label className={label}>
        General cost · to
        <input name="costMax" inputMode="numeric" defaultValue={cost?.max ?? ""} className={field} />
      </label>
      <div className="flex items-end pb-3">
        <button className={btn.primary}>Save</button>
      </div>
      <p className="text-[12px] text-ink-muted sm:col-span-4">
        The general cost is shown when the patient has not chosen a hospital, or the hospital has not given its own price for this disease (Hospitals → a hospital → Diseases &amp; rates).
      </p>
    </form>
  );
}

/**
 * Diseases: what a patient reads about a condition, how long they usually
 * stay, and the general cost shown when no hospital has its own price.
 */
export default async function DiseasesPage({ searchParams }: { searchParams: Promise<{ q?: string; open?: string; saved?: string; error?: string; spec?: string }> }) {
  if (!(await isAuthenticated())) redirect("/admin/login");
  const query = await searchParams;
  const q = (query.q ?? "").trim().toLowerCase();
  const [diseases, specialties, mapped] = await Promise.all([allDiseases(), listSpecialties(), hospitalCountByDisease()]);
  const specialtyName = (code: string) => specialties.find((item) => item._id === code)?.name.en ?? code;
  const shown = diseases.filter(
    (disease) =>
      (!query.spec || disease.primarySpecialtyCode === query.spec || disease.specialtyCodes.includes(query.spec)) &&
      (!q || disease.name.en.toLowerCase().includes(q) || disease._id.toLowerCase().includes(q) || (disease.icd10 ?? "").toLowerCase().includes(q)),
  );
  const configured = diseases.filter((disease) => disease.generalCost || disease.description?.en || disease.stay).length;

  return (
    <AdminShell title="Diseases" subtitle={`${diseases.length} diseases · ${configured} configured · description, stay and general cost`}>
      {query.saved ? <div className="mb-4"><Note tone="green" icon="check">Saved. The disease page shows it within a minute.</Note></div> : null}
      {query.error === "range" ? <div className="mb-4"><Note tone="red" icon="alert">Each &quot;from&quot; must be at or below its &quot;to&quot;, and numbers only.</Note></div> : null}
      {query.error === "missing" ? <div className="mb-4"><Note tone="red" icon="alert">That disease no longer exists.</Note></div> : null}

      <form method="get" className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={query.q ?? ""} placeholder="Search by name, code or ICD-10" className={`${field} max-w-sm`} />
        <select name="spec" defaultValue={query.spec ?? ""} className={`${field} max-w-xs`}>
          <option value="">All specialties</option>
          {specialties.map((item) => (
            <option key={item._id} value={item._id}>
              {item.name.en}
            </option>
          ))}
        </select>
        <button className={btn.ghost}>Filter</button>
        <Link href="/admin/diseases/guides" className={btn.ghost}>
          Treatment guides
        </Link>
      </form>

      {shown.length === 0 ? <Empty>No diseases match.</Empty> : null}
      <div className="flex flex-col gap-2">
        {shown.map((disease) => {
          const cost = disease.generalCost;
          return (
            <details key={disease._id} open={query.open === disease._id} className="rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(30,32,50,.04)]">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                  <b className="block text-[14px]">{disease.name.en}</b>
                  <small className="block text-xs text-ink-muted">
                    {disease._id}
                    {disease.icd10 ? ` · ICD-10 ${disease.icd10}` : ""} · {specialtyName(disease.primarySpecialtyCode)}
                  </small>
                </span>
                {cost ? <Pill tone="green">{`${cost.currency} ${cost.min.toLocaleString()}–${cost.max.toLocaleString()}`}</Pill> : <Pill tone="grey">No general cost</Pill>}
                <Pill tone={mapped.get(disease._id) ? "brand" : "grey"}>{`${mapped.get(disease._id) ?? 0} hospitals`}</Pill>
                <CIcon name="down" size={16} />
              </summary>
              <div className="border-t border-line p-4">
                <DiseaseForm disease={disease} q={query.q ?? ""} />
                <p className="mt-2 text-[12px] text-ink-muted">
                  Hospitals and doctors that treat it, with their own prices, are set on each hospital:{" "}
                  <Link href="/admin/hospitals" className="font-semibold text-brand hover:underline">
                    Hospitals → Diseases &amp; rates
                  </Link>
                  .
                </p>
              </div>
            </details>
          );
        })}
      </div>
    </AdminShell>
  );
}
