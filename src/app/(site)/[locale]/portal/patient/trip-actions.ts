"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ownedCase } from "@/lib/patient-portal";
import { hospitalChoices, saveTrip } from "@/lib/trip";
import { parseTrip } from "@/lib/trip-rules";
import { allowHit } from "@/lib/rate-limit";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n";

const FIELDS = ["hospitalId", "arrivalDate", "returnDate", "flightBooking", "flightFrom", "airline", "flightNumber", "arrivalTime", "cab", "hotel", "hotelNote", "interpreter", "companions", "note"] as const;

/**
 * The patient's trip choices: "Save draft" keeps them; "Send to coordinator"
 * also asks the desk to confirm them (refused while a date or the flight
 * number needs fixing). Only the case's own patient may change them.
 */
export async function tripAction(formData: FormData) {
  const raw = String(formData.get("locale") ?? "");
  const locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const reference = String(formData.get("reference") ?? "").trim().toUpperCase().slice(0, 40);
  const owned = reference ? await ownedCase(reference) : null;
  if (!owned || owned.viewer.role !== "patient") redirect(`/${locale}/portal/patient/login`);
  const path = `/${locale}/portal/patient/trip`;
  const back = (note: string) => `${path}?case=${encodeURIComponent(reference)}&${note}`;
  if (!allowHit(`trip:${reference}`, 30, 60 * 60_000)) redirect(back("err=slow"));

  const hospitals = await hospitalChoices(owned.record);
  const input = Object.fromEntries(FIELDS.map((field) => [field, String(formData.get(field) ?? "")]));
  const { trip, problems } = parseTrip(input, new Date().toISOString().slice(0, 10), hospitals.map((item) => item._id));
  const wantsSend = formData.get("intent") === "send";
  const sendIt = wantsSend && problems.length === 0;
  const hospital = hospitals.find((item) => item._id === trip.hospitalId) ?? null;
  await saveTrip(owned.record._id, trip, sendIt, hospital?.name ?? null, hospital?.city ?? null);
  revalidatePath(path);
  redirect(back(problems.length ? `check=${problems.join(",")}${wantsSend ? "&notsent=1" : ""}` : `ok=${sendIt ? "sent" : "draft"}`));
}
