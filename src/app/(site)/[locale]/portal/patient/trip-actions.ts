"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ownedCase } from "@/lib/patient-portal";
import { hospitalChoices, saveTrip, tripOf } from "@/lib/trip";
import { addCaseFiles } from "@/lib/journey";
import { parseTrip } from "@/lib/trip-rules";
import { allowHit } from "@/lib/rate-limit";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n";

const FIELDS = ["hospitalId", "arrivalDate", "returnDate", "flightBooking", "flightFrom", "arrivalTime", "cab", "hotel", "hotelNote", "interpreter", "companions", "note"] as const;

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
  // Booked their own flight: the ticket or boarding pass for each leg, kept with the case's travel documents.
  const before = tripOf(owned.record as { trip?: never });
  trip.tickets = { in: before.tickets?.in ?? null, out: before.tickets?.out ?? null };
  // The airline and number are no longer asked (the ticket shows them); an older draft keeps what it had.
  if (trip.flightBooking === "self") trip.flight = { ...trip.flight, airline: before.flight.airline, number: before.flight.number };
  if (trip.flightBooking === "self") {
    for (const [leg, field] of [["in", "ticketIn"], ["out", "ticketOut"]] as const) {
      const file = formData.get(field);
      if (!(file instanceof File) || file.size === 0) continue;
      const [added] = await addCaseFiles(owned.record._id, [file], { source: "patient", kind: "document", docKey: "ticket" }, "portal");
      if (added?.id) trip.tickets[leg] = added.id;
    }
  }
  await saveTrip(owned.record._id, trip, sendIt, hospital?.name ?? null, hospital?.city ?? null);
  revalidatePath(path);
  redirect(back(problems.length ? `check=${problems.join(",")}${wantsSend ? "&notsent=1" : ""}` : `ok=${sendIt ? "sent" : "draft"}`));
}
