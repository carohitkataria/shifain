"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/auth";
import { currentActor } from "@/lib/onboarding";
import { saveDiseaseSettings } from "@/lib/pricing";
import { readRange } from "@/lib/pricing-rules";

const text = (formData: FormData, name: string, max: number) => String(formData.get(name) ?? "").trim().slice(0, max);
const number = (formData: FormData, name: string): number | null => {
  const raw = text(formData, name, 12).replace(/[, ]/g, "");
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : null;
};
const CURRENCIES = ["USD", "INR", "EUR"] as const;

/** Saves what the team configures on a disease: description, typical stay and general cost. */
export async function saveDiseaseAction(formData: FormData) {
  if (!(await isAuthenticated())) redirect("/admin/login");
  const code = text(formData, "code", 60);
  const back = `/admin/diseases?q=${encodeURIComponent(text(formData, "q", 60))}&open=${encodeURIComponent(code)}`;
  const nights = readRange(number(formData, "nightsMin"), number(formData, "nightsMax"));
  const days = readRange(number(formData, "daysMin"), number(formData, "daysMax"));
  const cost = readRange(number(formData, "costMin"), number(formData, "costMax"));
  const bad =
    (number(formData, "nightsMin") !== null || number(formData, "nightsMax") !== null) && !nights ||
    (number(formData, "daysMin") !== null || number(formData, "daysMax") !== null) && !days ||
    (number(formData, "costMin") !== null || number(formData, "costMax") !== null) && !cost;
  if (!code || bad) redirect(`${back}&error=range`);
  const currency = CURRENCIES.find((item) => item === formData.get("currency")) ?? "USD";
  const description = { en: text(formData, "d_en", 2000), ru: text(formData, "d_ru", 2000), uz: text(formData, "d_uz", 2000) };
  const saved = await saveDiseaseSettings(
    code,
    {
      description: description.en ? description : null,
      stay: nights || days ? { inpatientNights: nights, daysInCountry: days } : null,
      generalCost: cost ? { currency, min: cost.min, max: cost.max } : null,
    },
    await currentActor(),
  );
  if (!saved) redirect(`${back}&error=missing`);
  revalidatePath("/admin/diseases");
  revalidatePath("/[locale]/conditions/[code]", "page");
  redirect(`${back}&saved=1`);
}
