/**
 * The patient's own choices for the trip — hospital, dates, flights, the car,
 * the hotel, an interpreter — kept on the case as a draft they can change
 * until they send it to their coordinator. Pure rules, no database: tested in
 * scripts/test/trip.test.mts.
 *
 * A draft is a wish list, not a booking: the coordinator confirms each part.
 * What the patient picks also switches the plan's package lines (flights,
 * airport transfers, accommodation, interpreter) so the estimate follows.
 */

export const FLIGHT_BOOKING = ["shifain", "self", "later"] as const;
export const CAB_CHOICES = ["pickup", "pickup-drop", "daily", "none"] as const;
export const HOTEL_CHOICES = ["shifain", "self"] as const;

export type FlightBooking = (typeof FLIGHT_BOOKING)[number];
export type CabChoice = (typeof CAB_CHOICES)[number];
export type HotelChoice = (typeof HOTEL_CHOICES)[number];

export type TripChoices = {
  status: "draft" | "sent";
  /** A published partner hospital, or null: "let my coordinator recommend". */
  hospitalId: string | null;
  /** They picked "let my coordinator recommend" themselves, so an earlier choice no longer stands. */
  hospitalOpen?: boolean;
  arrivalDate: string | null;
  returnDate: string | null;
  flightBooking: FlightBooking;
  /** When they book the flight themselves: where from and when it lands (airline and number from older drafts). */
  flight: { from: string; airline: string; number: string; arrivalTime: string };
  /** Their ticket or boarding pass, one for the flight in and one for the flight home (file ids on the case). */
  tickets?: { in: string | null; out: string | null };
  cab: CabChoice;
  hotel: HotelChoice;
  hotelNote: string;
  interpreter: boolean;
  companions: number;
  note: string;
  savedAt: string | null;
  sentAt: string | null;
};

export const emptyTrip = (): TripChoices => ({
  status: "draft",
  hospitalId: null,
  arrivalDate: null,
  returnDate: null,
  flightBooking: "later",
  flight: { from: "", airline: "", number: "", arrivalTime: "" },
  cab: "pickup-drop",
  hotel: "shifain",
  hotelNote: "",
  interpreter: false,
  companions: 0,
  note: "",
  savedAt: null,
  sentAt: null,
});

export type TripProblem = "arrival-past" | "return-before" | "flight-details";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const pick = <T extends string>(options: readonly T[], value: string | undefined, fallback: T): T => (options.includes(value as T) ? (value as T) : fallback);
const clip = (value: string | undefined, length: number) => (value ?? "").trim().slice(0, length);

/**
 * Reads the form (field name → value) into a trip. Anything unreadable falls
 * back to the default; dates that make no sense are kept out and reported, so
 * a draft always saves but cannot be sent with them.
 */
export function parseTrip(input: Record<string, string | undefined>, today: string, hospitalIds: readonly string[]): { trip: TripChoices; problems: TripProblem[] } {
  const base = emptyTrip();
  const problems: TripProblem[] = [];
  let arrivalDate = ISO.test(input.arrivalDate ?? "") ? input.arrivalDate! : null;
  let returnDate = ISO.test(input.returnDate ?? "") ? input.returnDate! : null;
  if (arrivalDate && arrivalDate < today) {
    problems.push("arrival-past");
    arrivalDate = null;
  }
  if (returnDate && arrivalDate && returnDate <= arrivalDate) {
    problems.push("return-before");
    returnDate = null;
  }
  const flightBooking = pick(FLIGHT_BOOKING, input.flightBooking, base.flightBooking);
  const flight = {
    from: clip(input.flightFrom, 80),
    airline: clip(input.airline, 60),
    number: clip(input.flightNumber, 12).toUpperCase().replace(/\s+/g, ""),
    arrivalTime: TIME.test(input.arrivalTime ?? "") ? input.arrivalTime! : "",
  };
  // Booked themselves: the landing date and time are what we need to meet them at the airport.
  if (flightBooking === "self" && (!arrivalDate || !flight.arrivalTime)) problems.push("flight-details");
  const companions = Math.max(0, Math.min(2, Math.round(Number(input.companions) || 0)));
  const hospitalId = input.hospitalId && hospitalIds.includes(input.hospitalId) ? input.hospitalId : null;
  return {
    trip: {
      ...base,
      hospitalId,
      hospitalOpen: input.hospitalId === "",
      arrivalDate,
      returnDate,
      flightBooking,
      // Shifain books: where from is all we need. Booked themselves: the whole flight.
      flight: flightBooking === "self" ? flight : flightBooking === "shifain" ? { ...base.flight, from: flight.from } : base.flight,
      cab: pick(CAB_CHOICES, input.cab, base.cab),
      hotel: pick(HOTEL_CHOICES, input.hotel, base.hotel),
      hotelNote: clip(input.hotelNote, 300),
      interpreter: input.interpreter === "yes",
      companions,
      note: clip(input.note, 600),
    },
    problems,
  };
}

/**
 * The plan's package lines the trip decides. A flight left "decide later"
 * changes nothing; every other choice switches its line on or off.
 */
export function packagesFromTrip(trip: TripChoices): Record<string, boolean> {
  const out: Record<string, boolean> = {
    "airport-transfers": trip.cab !== "none",
    accommodation: trip.hotel === "shifain",
    interpreter: trip.interpreter,
  };
  if (trip.flightBooking !== "later") out.flights = trip.flightBooking === "shifain";
  return out;
}

const CAB_WORDS: Record<CabChoice, string> = {
  pickup: "airport pickup",
  "pickup-drop": "airport pickup and drop",
  daily: "airport pickup and drop, and a car for hospital visits",
  none: "no car",
};

/** The draft in a few plain lines, for the coordinator's email and task. Nothing clinical. */
export function tripSummary(trip: TripChoices, hospitalName: string | null): string[] {
  const lines = [
    `Hospital: ${hospitalName ?? "coordinator to recommend"}`,
    `Dates: ${trip.arrivalDate ? `arrive ${trip.arrivalDate}` : "arrival not decided"}${trip.returnDate ? `, return ${trip.returnDate}` : ""}`,
    `Flights: ${
      trip.flightBooking === "shifain"
        ? `Shifain to book${trip.flight.from ? ` from ${trip.flight.from}` : ""}`
        : trip.flightBooking === "self"
          ? `booked by the patient — ${[trip.flight.airline, trip.flight.number, trip.flight.from ? `from ${trip.flight.from}` : "", trip.flight.arrivalTime ? `lands ${trip.arrivalDate ?? ""} ${trip.flight.arrivalTime}`.replace(/\s+/g, " ") : "", trip.tickets?.in ? "(ticket uploaded)" : "", trip.tickets?.out ? "(return ticket uploaded)" : ""].filter(Boolean).join(" ")}`
          : "to decide later"
    }`,
    `Car: ${CAB_WORDS[trip.cab]}`,
    `Hotel: ${trip.hotel === "shifain" ? "Shifain to arrange" : "own arrangement"}${trip.hotelNote ? ` (${trip.hotelNote})` : ""}`,
    `Interpreter: ${trip.interpreter ? "yes" : "no"}`,
    `Travelling with: ${trip.companions === 0 ? "nobody" : `${trip.companions} companion${trip.companions > 1 ? "s" : ""}`}`,
  ];
  if (trip.note) lines.push(`Note: ${trip.note}`);
  return lines;
}

// ---------------------------------------------------------------- the day-by-day view

/** How a step of the trip stands: arranged by Shifain, the patient's own, not decided yet, or not needed. */
export type StepState = "arranged" | "own" | "open" | "off";
export type StepKind = "flight-in" | "pickup" | "hotel-in" | "treatment" | "car" | "hotel-out" | "drop" | "flight-out";
/** Which tab of the planner changes this step. */
export type StepTab = "flights" | "hospital" | "stay" | "car";
export type TripStep = { kind: StepKind; state: StepState; tab: StepTab; title?: string; detail?: string };
export type TripDay = { day: number; date: string | null; role: "arrival" | "treatment" | "departure"; steps: TripStep[] };

const DAY_MS = 86_400_000;
const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** Nights between arrival and return, or null until both are chosen. */
export const tripNights = (trip: Pick<TripChoices, "arrivalDate" | "returnDate">): number | null =>
  trip.arrivalDate && trip.returnDate ? Math.max(0, Math.round((Date.parse(trip.returnDate) - Date.parse(trip.arrivalDate)) / DAY_MS)) : null;

const firstNumber = (label: string) => {
  const match = /(\d+)/.exec(label);
  return match ? Number(match[1]) : null;
};

/**
 * The trip laid out day by day, the way a package planner shows it: arrival
 * (flight, pickup, check-in), the plan's treatment days, departure (check-out,
 * drop, flight home). Each step says whether Shifain arranges it, the patient
 * does, it is still open, or not needed — and which tab changes it.
 */
export function tripDays(trip: TripChoices, itinerary: readonly { day: string; title: string; detail: string }[]): TripDay[] {
  const flightState: StepState = trip.flightBooking === "shifain" ? "arranged" : trip.flightBooking === "self" ? "own" : "open";
  const hotelState: StepState = trip.hotel === "shifain" ? "arranged" : "own";
  const pickup: StepState = trip.cab === "none" ? "off" : "arranged";
  const drop: StepState = trip.cab === "pickup-drop" || trip.cab === "daily" ? "arranged" : "off";

  // Plan lines by their first day number ("Day 3", "Days 4–5"); lines without one go on the first treatment day.
  const byDay = new Map<number, { title: string; detail: string }[]>();
  for (const item of itinerary) {
    const n = Math.max(1, firstNumber(item.day) ?? 1);
    byDay.set(n, [...(byDay.get(n) ?? []), { title: item.title, detail: item.detail }]);
  }
  const nights = tripNights(trip);
  const lastPlanDay = Math.max(0, ...byDay.keys());
  const total = Math.max(2, nights != null ? nights + 1 : 0, lastPlanDay + (nights != null ? 0 : 1));

  const days: TripDay[] = [];
  for (let n = 1; n <= total; n++) {
    const role: TripDay["role"] = n === 1 ? "arrival" : n === total ? "departure" : "treatment";
    const steps: TripStep[] = [];
    if (role === "arrival") {
      steps.push({ kind: "flight-in", state: flightState, tab: "flights" });
      steps.push({ kind: "pickup", state: pickup, tab: "car" });
      steps.push({ kind: "hotel-in", state: hotelState, tab: "stay" });
    }
    const plans = byDay.get(n) ?? [];
    if (plans.length && trip.cab === "daily" && role !== "arrival") steps.push({ kind: "car", state: "arranged", tab: "car" });
    for (const item of plans) steps.push({ kind: "treatment", state: "arranged", tab: "hospital", title: item.title, detail: item.detail });
    if (role === "departure") {
      steps.push({ kind: "hotel-out", state: hotelState, tab: "stay" });
      steps.push({ kind: "drop", state: drop, tab: "car" });
      steps.push({ kind: "flight-out", state: flightState, tab: "flights" });
    }
    days.push({ day: n, date: trip.arrivalDate ? addDays(trip.arrivalDate, n - 1) : null, role, steps });
  }
  return days;
}

// ---------------------------------------------------------------- filled in from the plan and the case

/** The return date the plan gives: its days in India counted from the arrival (day 1 is the arrival). */
export function returnFromPlan(arrivalDate: string | null, plan: { stay?: { daysInCountry?: number } | null; itinerary?: readonly { day: string }[] } | null): string | null {
  if (!arrivalDate || !ISO.test(arrivalDate) || !plan) return null;
  const fromItinerary = Math.max(0, ...(plan.itinerary ?? []).flatMap((item) => (item.day.match(/\d+/g) ?? []).map(Number)));
  const days = plan.stay?.daysInCountry && plan.stay.daysInCountry > 1 ? plan.stay.daysInCountry : fromItinerary ? fromItinerary + 1 : 0;
  return days > 1 ? addDays(arrivalDate, days - 1) : null;
}

/**
 * The hospital the trip starts from: whichever was set last, the patient's
 * draft, their choice on My options, the price they accepted, or the one the
 * coordinator put on the case. An `open` entry is a choice of no hospital:
 * when it is the latest, there is none to start from.
 */
export function latestHospital(candidates: readonly { id: string | null | undefined; at: string | null | undefined; open?: boolean }[]): string | null {
  let best: { id: string | null; at: string } | null = null;
  for (const item of candidates) {
    if (!item.id && !item.open) continue;
    const at = item.at ?? "";
    if (!best || at > best.at) best = { id: item.id ?? null, at };
  }
  return best?.id ?? null;
}
