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
export const HOTEL_CHOICES = ["shifain", "self", "none"] as const;

export type FlightBooking = (typeof FLIGHT_BOOKING)[number];
export type CabChoice = (typeof CAB_CHOICES)[number];
export type HotelChoice = (typeof HOTEL_CHOICES)[number];

export type TripChoices = {
  status: "draft" | "sent";
  /** A published partner hospital, or null: "let my coordinator recommend". */
  hospitalId: string | null;
  arrivalDate: string | null;
  returnDate: string | null;
  flightBooking: FlightBooking;
  /** When they book the flight themselves: what they booked. */
  flight: { from: string; airline: string; number: string; arrivalTime: string };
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
  // Booked themselves: we need the flight number to meet them at the airport.
  if (flightBooking === "self" && !flight.number) problems.push("flight-details");
  const companions = Math.max(0, Math.min(2, Math.round(Number(input.companions) || 0)));
  const hospitalId = input.hospitalId && hospitalIds.includes(input.hospitalId) ? input.hospitalId : null;
  return {
    trip: {
      ...base,
      hospitalId,
      arrivalDate,
      returnDate,
      flightBooking,
      flight: flightBooking === "self" ? flight : base.flight,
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
        ? "Shifain to book"
        : trip.flightBooking === "self"
          ? `booked by the patient — ${[trip.flight.airline, trip.flight.number, trip.flight.from ? `from ${trip.flight.from}` : "", trip.flight.arrivalTime ? `lands ${trip.flight.arrivalTime}` : ""].filter(Boolean).join(" ")}`
          : "to decide later"
    }`,
    `Car: ${CAB_WORDS[trip.cab]}`,
    `Hotel: ${trip.hotel === "shifain" ? "Shifain to arrange" : trip.hotel === "self" ? "own arrangement" : "not needed"}${trip.hotelNote ? ` (${trip.hotelNote})` : ""}`,
    `Interpreter: ${trip.interpreter ? "yes" : "no"}`,
    `Travelling with: ${trip.companions === 0 ? "nobody" : `${trip.companions} companion${trip.companions > 1 ? "s" : ""}`}`,
  ];
  if (trip.note) lines.push(`Note: ${trip.note}`);
  return lines;
}
