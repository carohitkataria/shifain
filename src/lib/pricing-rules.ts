/**
 * Disease settings and hospital rates, and which price a patient sees. Pure:
 * no database, tested in scripts/test/pricing.test.mts.
 *
 *   Disease (configured in Console → Catalogue → Diseases)
 *     description, typical stay, and a general cost estimate: what a patient
 *     sees when no hospital has given its own price.
 *
 *   Hospital rate (Console → Catalogue → Hospitals → a hospital → Diseases & rates)
 *     one row per disease the hospital treats, optionally for one of its
 *     doctors: price range, stay. A row is also the mapping: the hospital
 *     (and that doctor) treats this disease.
 *
 * Which price is shown, most specific first:
 *   1. that doctor's rate at that hospital
 *   2. the hospital's rate for the disease (any doctor)
 *   3. the disease's general cost estimate
 */

export type Range = { min: number; max: number };

/** What the team configures on a disease. All optional: seeded diseases have none of it yet. */
export type DiseaseSettings = {
  /** In English, Russian and Uzbek (an empty language falls back to English). */
  description?: { en: string; ru: string; uz: string } | null;
  /** Nights in hospital, and days in India in all. */
  stay?: { inpatientNights: Range | null; daysInCountry: Range | null } | null;
  /** The general estimate, used when no hospital has its own price. */
  generalCost?: { currency: string; min: number; max: number } | null;
};

export type HospitalRate = {
  _id: string;
  hospitalId: string;
  diseaseCode: string;
  /** Null: the hospital's rate whichever doctor treats it. */
  doctorId: string | null;
  currency: string;
  priceMin: number | null;
  priceMax: number | null;
  /** Days in hospital for this package, when the hospital said. */
  stayDays: number | null;
  inclusions: string | null;
  /** The hospital Shifain suggests first for this disease; set with the star in the console. */
  starred?: boolean;
  active: boolean;
  updatedAt: string;
};

export type PriceSource = "doctor" | "hospital" | "general" | "none";

export type ResolvedPrice = {
  source: PriceSource;
  currency: string | null;
  min: number | null;
  max: number | null;
  stayDays: number | null;
  rateId: string | null;
};

const priced = (rate: HospitalRate) => rate.active && (rate.priceMin !== null || rate.priceMax !== null);

/** The price to show for a disease, for a hospital and doctor when chosen. */
export function resolvePrice(
  diseaseCode: string,
  disease: DiseaseSettings | null,
  rates: HospitalRate[],
  choice: { hospitalId?: string | null; doctorId?: string | null } = {},
): ResolvedPrice {
  const forDisease = rates.filter((rate) => rate.diseaseCode === diseaseCode && priced(rate));
  const pick = (rate: HospitalRate, source: PriceSource): ResolvedPrice => ({
    source,
    currency: rate.currency,
    min: rate.priceMin ?? rate.priceMax,
    max: rate.priceMax ?? rate.priceMin,
    stayDays: rate.stayDays,
    rateId: rate._id,
  });
  if (choice.hospitalId) {
    const atHospital = forDisease.filter((rate) => rate.hospitalId === choice.hospitalId);
    const doctorRate = choice.doctorId ? atHospital.find((rate) => rate.doctorId === choice.doctorId) : undefined;
    if (doctorRate) return pick(doctorRate, "doctor");
    const hospitalRate = atHospital.find((rate) => rate.doctorId === null);
    if (hospitalRate) return pick(hospitalRate, "hospital");
  }
  const general = disease?.generalCost;
  if (general && (general.min > 0 || general.max > 0)) {
    return { source: "general", currency: general.currency, min: general.min || general.max, max: general.max || general.min, stayDays: null, rateId: null };
  }
  return { source: "none", currency: null, min: null, max: null, stayDays: null, rateId: null };
}

/** The lowest active price for a disease across hospitals: "from $X". Null when none. */
export function lowestRate(diseaseCode: string, rates: HospitalRate[]): HospitalRate | null {
  return (
    rates
      .filter((rate) => rate.diseaseCode === diseaseCode && priced(rate))
      .sort((a, b) => (a.priceMin ?? a.priceMax ?? Infinity) - (b.priceMin ?? b.priceMax ?? Infinity))[0] ?? null
  );
}

export type RateCheck = {
  disease: { primarySpecialtyCode: string; specialtyCodes: string[] } | null;
  hospitalSpecialties: string[];
  /** The doctor's specialties, and whether they are linked to this hospital. Null for a hospital-wide row. */
  doctor: { specialties: string[]; atHospital: boolean } | null;
  priceMin: number | null;
  priceMax: number | null;
  duplicate: boolean;
};

/**
 * Why a rate row cannot be saved, in words for the team; empty when it can.
 * The disease must belong to one of the hospital's specialties, and the
 * doctor must work at the hospital in one of the disease's specialties.
 */
export function rateProblems(check: RateCheck): string[] {
  const problems: string[] = [];
  if (!check.disease) return ["Choose the disease."];
  const diseaseSpecialties = new Set([check.disease.primarySpecialtyCode, ...check.disease.specialtyCodes]);
  if (!check.hospitalSpecialties.some((code) => diseaseSpecialties.has(code))) {
    problems.push("This hospital has none of the disease's specialties. Add the specialty to the hospital first (Onboarding → Specialties).");
  }
  if (check.doctor) {
    if (!check.doctor.atHospital) problems.push("This doctor is not linked to the hospital. Add them under Onboarding → Doctors first.");
    if (!check.doctor.specialties.some((code) => diseaseSpecialties.has(code))) problems.push("This doctor's specialty does not treat this disease.");
  }
  if (check.priceMin !== null && check.priceMin < 0) problems.push("Prices cannot be negative.");
  if (check.priceMin !== null && check.priceMax !== null && check.priceMin > check.priceMax) problems.push("The lowest price is above the highest.");
  if (check.duplicate) problems.push("There is already a row for this disease and doctor at this hospital. Edit that one instead.");
  return problems;
}

/** Whether a range was given in a sensible order; either end may be missing. */
export function readRange(min: number | null, max: number | null): Range | null {
  if (min === null && max === null) return null;
  const low = min ?? max!;
  const high = max ?? min!;
  return low <= high ? { min: low, max: high } : null;
}
