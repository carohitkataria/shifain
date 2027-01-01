/**
 * The care plan the patient's own choices already describe: the flights,
 * the airport car, the hotel and the dates. The desk fills it in one press
 * instead of adding each line by hand. No database.
 */
import type { CareTeam, JourneyItem, JourneyKind } from "./journey-rules";
import type { TripChoices } from "./trip-rules";

export type FillItem = Omit<JourneyItem, "id" | "updatedAt"> & { id: string | null };
export type CareFill = { care: Partial<CareTeam>; items: FillItem[] };

type FillCase = {
  /** Null until the patient has saved their trip: the planner's defaults are not their choices. */
  trip: TripChoices | null;
  /** They said yes to a hospital's price. Before that their own flight stays pending: a booked flight reads as a yes (flow-rules.ts hasAccepted). */
  accepted: boolean;
  hospitalId: string | null;
  hospitalName: string | null;
  care: Partial<CareTeam> | null | undefined;
  journey: readonly JourneyItem[] | null | undefined;
};

/**
 * What the choices add or change. Items already booked or done are the desk's
 * own work and are left alone; a pending item of the same kind is brought up
 * to date; anything missing is added.
 */
export function careFromChoices({ trip, accepted, hospitalId, hospitalName, care, journey }: FillCase): CareFill {
  const patch: Partial<CareTeam> = {};
  if (hospitalId && !care?.hospitalId) patch.hospitalId = hospitalId;
  if (!trip) return { care: patch, items: [] };
  if (trip.hotel === "shifain") {
    if (trip.arrivalDate && !care?.checkIn) patch.checkIn = trip.arrivalDate;
    if (trip.returnDate && !care?.checkOut) patch.checkOut = trip.returnDate;
  }

  const wanted: Omit<FillItem, "id">[] = [];
  const self = trip.flightBooking === "self";
  const lands = self ? trip.flight.arrivalTime || null : null;
  if (trip.flightBooking !== "later" || trip.arrivalDate) {
    wanted.push({
      kind: "flight-in",
      title: "Flight to India",
      status: accepted && self && trip.arrivalDate && lands ? "booked" : "pending",
      date: trip.arrivalDate,
      time: lands,
      place: null,
      detail: self ? `Booked by the patient${trip.flight.from ? ` from ${trip.flight.from}` : ""}${trip.tickets?.in ? " · ticket uploaded" : ""}` : trip.flightBooking === "shifain" ? `Shifain to book${trip.flight.from ? ` from ${trip.flight.from}` : ""}` : "Flight not decided yet",
      bring: null,
    });
  }
  if (trip.cab !== "none") {
    wanted.push({ kind: "pickup", title: "Airport pickup", status: "pending", date: trip.arrivalDate, time: lands, place: "Airport", detail: trip.companions ? `${trip.companions + 1} people` : null, bring: null });
  }
  if (trip.hotel === "shifain") {
    wanted.push({ kind: "hotel", title: "Hotel near the hospital", status: "pending", date: trip.arrivalDate, time: null, place: hospitalName, detail: trip.hotelNote || null, bring: null });
  }
  if (trip.returnDate || trip.flightBooking !== "later") {
    wanted.push({
      kind: "flight-out",
      title: "Flight home",
      status: accepted && self && trip.tickets?.out ? "booked" : "pending",
      date: trip.returnDate,
      time: null,
      place: null,
      detail: self ? `Booked by the patient${trip.tickets?.out ? " · ticket uploaded" : ""}` : trip.flightBooking === "shifain" ? "Shifain to book" : "Flight not decided yet",
      bring: null,
    });
  }

  const items: FillItem[] = [];
  for (const item of wanted) {
    const existing = (journey ?? []).filter((entry) => entry.kind === item.kind && entry.status !== "cancelled");
    if (existing.some((entry) => entry.status === "booked" || entry.status === "done")) continue;
    const pending = existing.find((entry) => entry.status === "pending") ?? null;
    if (pending && same(pending, item)) continue;
    items.push({ ...item, id: pending?.id ?? null, title: pending?.title ?? item.title, bring: pending?.bring ?? item.bring });
  }
  return { care: patch, items };
}

const same = (a: Pick<JourneyItem, "date" | "time" | "status" | "detail">, b: Pick<JourneyItem, "date" | "time" | "status" | "detail">) =>
  a.date === b.date && a.time === b.time && a.status === b.status && a.detail === b.detail;

/** The journey kinds the choices can fill. */
export const FILL_KINDS: readonly JourneyKind[] = ["flight-in", "pickup", "hotel", "flight-out"];
