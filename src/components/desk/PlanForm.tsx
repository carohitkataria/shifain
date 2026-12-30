import { CIcon } from "@/components/console/CIcon";
import { area, btn, field, label } from "@/components/console/ui";
import { PLAN_PACKAGE_OPTIONS, type Plan } from "@/lib/ai/plan-schema";
import { listCities, listDiseases, listTreatments } from "@/lib/catalogue";

/** The plan written by hand, on the owner's drawer and the coordinator's desk alike. `children` holds the hidden fields the action needs. */
export async function PlanForm({ plan, locale, action, children }: { plan: Plan | null; locale: string; action: (form: FormData) => Promise<void>; children: React.ReactNode }) {
  const [diseases, treatments, cities] = await Promise.all([listDiseases().catch(() => []), listTreatments().catch(() => []), listCities().catch(() => [])]);
  return (
    <form action={action} className="mt-3">
      {children}
      <label className={label}>
        What we understood — the patient reads this, in their language ({locale})
        <textarea name="understanding" required defaultValue={plan?.understanding ?? ""} className={area} />
      </label>
      <div className="grid gap-x-3 sm:grid-cols-3">
        <label className={label}>
          Condition
          <select name="diseaseCode" defaultValue={plan?.diseaseCode ?? ""} className={field}>
            <option value="">Not sure yet</option>
            {diseases.map((item) => (
              <option key={item._id} value={item._id}>
                {item.name.en}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Treatment
          <select name="treatmentCode" defaultValue={plan?.recommendedTreatmentCode ?? ""} className={field}>
            <option value="">Not decided yet</option>
            {treatments.map((item) => (
              <option key={item._id} value={item._id}>
                {item.name.en}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          City
          <select name="city" defaultValue={plan?.destinationCity ?? ""} className={field}>
            <option value="">Not decided yet</option>
            {cities.map((item) => (
              <option key={item._id} value={item.name}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Nights in hospital
          <input name="inpatientNights" type="number" min={0} defaultValue={plan?.stay.inpatientNights ?? ""} placeholder="From the catalogue" className={field} />
        </label>
        <label className={label}>
          Days in the country
          <input name="daysInCountry" type="number" min={0} defaultValue={plan?.stay.daysInCountry ?? ""} placeholder="From the catalogue" className={field} />
        </label>
      </div>
      <fieldset className={label}>
        Package
        <div className="mt-1.5 flex flex-wrap gap-3 text-[13px] font-medium text-ink">
          {PLAN_PACKAGE_OPTIONS.map((item) => (
            <label key={item} className="flex items-center gap-1.5">
              <input type="checkbox" name="packages" value={item} defaultChecked={plan ? plan.suggestedPackage.includes(item) : ["visa-support", "airport-transfers", "accommodation", "interpreter"].includes(item)} />
              {item}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-x-3 sm:grid-cols-2">
        <label className={label}>
          Questions for the patient (one per line)
          <textarea name="questions" defaultValue={plan?.questionsForPatient.join("\n") ?? ""} className={area} />
        </label>
        <label className={label}>
          Reports still needed (one per line)
          <textarea name="missing" defaultValue={plan?.missingReports.join("\n") ?? ""} className={area} />
        </label>
      </div>
      <label className={label}>
        Urgent warning for the patient (only if they should see a doctor now)
        <input name="redFlag" defaultValue={plan?.redFlag?.present ? plan.redFlag.message : ""} className={field} />
      </label>
      <button className={btn.primary}>
        <CIcon name="check" size={16} />
        Save the plan and tell the patient
      </button>
    </form>
  );
}
