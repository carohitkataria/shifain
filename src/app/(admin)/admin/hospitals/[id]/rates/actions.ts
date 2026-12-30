"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { loadHospitalOnboarding } from "@/lib/onboarding";
import { deleteRate, ratesForHospital, saveRate } from "@/lib/pricing";
import { rateProblems } from "@/lib/pricing-rules";
import type { Disease } from "@/lib/catalogue";

const text = (formData: FormData, name: string, max: number) => String(formData.get(name) ?? "").trim().slice(0, max);
const number = (formData: FormData, name: string): number | null => {
  const raw = text(formData, name, 12).replace(/[, ]/g, "");
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
};
const CURRENCIES = ["USD", "INR", "EUR"] as const;

/**
 * One row of a hospital's diseases and rates: the hospital (and, when chosen,
 * one of its doctors) treats this disease, at this price. Checked against the
 * hospital's specialties and the doctor's before it is saved.
 */
export async function saveRateAction(formData: FormData) {
  if (!(await isAuthenticated())) redirect("/admin/login");
  const hospitalId = text(formData, "hospitalId", 80);
  const page = `/admin/hospitals/${encodeURIComponent(hospitalId)}/rates`;
  const data = await loadHospitalOnboarding(hospitalId);
  if (!data) redirect("/admin/hospitals");

  const id = text(formData, "id", 60) || null;
  const diseaseCode = text(formData, "diseaseCode", 60);
  const doctorId = text(formData, "doctorId", 80) || null;
  const priceMin = number(formData, "priceMin");
  const priceMax = number(formData, "priceMax");
  const disease = await (await getDb()).collection<Disease>("diseases").findOne({ _id: diseaseCode });
  const linked = doctorId ? data.doctors.find((item) => item.doctor._id === doctorId) : null;
  const existing = await ratesForHospital(hospitalId);
  const problems = rateProblems({
    disease: disease ? { primarySpecialtyCode: disease.primarySpecialtyCode, specialtyCodes: disease.specialtyCodes ?? [] } : null,
    hospitalSpecialties: data.hospital.specialtyCodes ?? [],
    doctor: doctorId
      ? {
          atHospital: Boolean(linked),
          specialties: linked ? [...new Set([linked.link.specialtyCode, linked.doctor.specialtyCode, ...(linked.doctor.specialties ?? []).map((item) => item.code)].filter((code): code is string => Boolean(code)))] : [],
        }
      : null,
    priceMin,
    priceMax,
    duplicate: existing.some((row) => row._id !== id && row.diseaseCode === diseaseCode && row.doctorId === doctorId),
  });
  if (problems.length) redirect(`${page}?error=${encodeURIComponent(problems[0])}`);

  const stay = number(formData, "stayDays");
  await saveRate({
    _id: id,
    hospitalId,
    diseaseCode,
    doctorId,
    currency: CURRENCIES.find((item) => item === formData.get("currency")) ?? "USD",
    priceMin,
    priceMax,
    stayDays: stay !== null && stay > 0 ? Math.round(stay) : null,
    inclusions: text(formData, "inclusions", 600) || null,
    starred: formData.get("starred") === "on",
    active: formData.get("active") !== "off",
  });
  revalidatePath(page);
  revalidatePath("/[locale]/conditions/[code]", "page");
  redirect(`${page}?saved=1`);
}

export async function deleteRateAction(formData: FormData) {
  if (!(await isAuthenticated())) redirect("/admin/login");
  const hospitalId = text(formData, "hospitalId", 80);
  await deleteRate(hospitalId, text(formData, "id", 60));
  revalidatePath("/[locale]/conditions/[code]", "page");
  redirect(`/admin/hospitals/${encodeURIComponent(hospitalId)}/rates?saved=deleted`);
}
