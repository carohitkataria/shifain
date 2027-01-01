/**
 * The patient's trip draft (hospital, dates, flights, car, stay, interpreter)
 * and where a patient lands after opening a case. No database.
 *
 *   node --experimental-strip-types scripts/test/trip.test.mts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyTrip, latestHospital, packagesFromTrip, parseTrip, returnFromPlan, tripDays, tripNights, tripSummary } from "../../src/lib/trip-rules.ts";
import { careFromChoices } from "../../src/lib/care-fill-rules.ts";

const TODAY = "2026-12-16";
const HOSPITALS = ["h-medanta-the-medicity-gurgaon", "h-wellmed-hospitals-gurgaon"];

// A full draft reads back as typed.
const full = parseTrip(
  {
    hospitalId: "h-medanta-the-medicity-gurgaon",
    arrivalDate: "2027-01-10",
    returnDate: "2027-01-24",
    flightBooking: "self",
    flightFrom: "Tashkent",
    airline: "Uzbekistan Airways",
    flightNumber: "hy 421",
    arrivalTime: "05:55",
    cab: "daily",
    hotel: "shifain",
    hotelNote: "kitchen please",
    interpreter: "yes",
    companions: "1",
    note: "Wheelchair at the airport",
  },
  TODAY,
  HOSPITALS,
);
assert.deepEqual(full.problems, []);
assert.equal(full.trip.hospitalId, "h-medanta-the-medicity-gurgaon");
assert.deepEqual(full.trip.flight, { from: "Tashkent", airline: "Uzbekistan Airways", number: "HY421", arrivalTime: "05:55" });
assert.equal(full.trip.interpreter, true);
assert.equal(full.trip.companions, 1);
assert.equal(full.trip.status, "draft");

// Anything unreadable falls back; a hospital that is not a published partner is not kept.
const odd = parseTrip({ hospitalId: "h-not-a-partner", flightBooking: "rocket", cab: "helicopter", companions: "9" }, TODAY, HOSPITALS);
assert.equal(odd.trip.hospitalId, null);
assert.equal(odd.trip.flightBooking, "later");
assert.equal(odd.trip.cab, "pickup-drop");
assert.equal(odd.trip.companions, 2);

// Dates that make no sense are dropped and reported (a draft still saves; it cannot be sent).
assert.deepEqual(parseTrip({ arrivalDate: "2026-12-01" }, TODAY, HOSPITALS).problems, ["arrival-past"]);
const backwards = parseTrip({ arrivalDate: "2027-01-10", returnDate: "2027-01-05" }, TODAY, HOSPITALS);
assert.deepEqual(backwards.problems, ["return-before"]);
assert.equal(backwards.trip.returnDate, null);
// Booked their own flight: the landing date and time, not the flight number, are what we need to meet them.
assert.deepEqual(parseTrip({ flightBooking: "self" }, TODAY, HOSPITALS).problems, ["flight-details"]);
assert.deepEqual(parseTrip({ flightBooking: "self", arrivalDate: "2027-01-10" }, TODAY, HOSPITALS).problems, ["flight-details"]);
assert.deepEqual(parseTrip({ flightBooking: "self", arrivalDate: "2027-01-10", arrivalTime: "05:55" }, TODAY, HOSPITALS).problems, []);
// "No stay needed" is gone: an old value falls back to the default.
assert.equal(parseTrip({ hotel: "none" }, TODAY, HOSPITALS).trip.hotel, "shifain");

// The return date follows the plan: its days in India, counted from the arrival.
assert.equal(returnFromPlan("2027-01-10", { stay: { daysInCountry: 7 } }), "2027-01-16");
assert.equal(returnFromPlan("2027-01-10", { itinerary: [{ day: "Day 1" }, { day: "Days 3–4" }] }), "2027-01-14", "last itinerary day, plus the day home");
assert.equal(returnFromPlan(null, { stay: { daysInCountry: 7 } }), null);
assert.equal(returnFromPlan("2027-01-10", null), null);

// The planner starts on whichever hospital was chosen last.
assert.equal(latestHospital([{ id: "a", at: "2027-01-01" }, { id: "b", at: "2027-01-03" }, { id: null, at: "2027-01-05" }]), "b");
assert.equal(latestHospital([{ id: undefined, at: null }]), null);
// "Let my coordinator recommend" stands until something newer is chosen.
assert.equal(latestHospital([{ id: null, at: "2027-01-05", open: true }, { id: "b", at: "2027-01-03" }]), null);
assert.equal(latestHospital([{ id: null, at: "2027-01-05", open: true }, { id: "b", at: "2027-01-06" }]), "b");
assert.equal(parseTrip({ hospitalId: "" }, TODAY, HOSPITALS).trip.hospitalOpen, true);
assert.equal(parseTrip({ hospitalId: HOSPITALS[0] }, TODAY, HOSPITALS).trip.hospitalOpen, false);

// The desk fills the care plan from the choices; booked items are never touched.
{
  const trip = { ...emptyTrip(), arrivalDate: "2027-01-10", returnDate: "2027-01-17", flightBooking: "self" as const, flight: { from: "Tashkent", airline: "", number: "", arrivalTime: "05:55" }, tickets: { in: "f1", out: null } };
  const fill = careFromChoices({ trip, accepted: true, hospitalId: "h-a", hospitalName: "A", care: null, journey: [] });
  assert.deepEqual(fill.care, { hospitalId: "h-a", checkIn: "2027-01-10", checkOut: "2027-01-17" });
  assert.deepEqual(fill.items.map((item) => [item.kind, item.status, item.date]), [["flight-in", "booked", "2027-01-10"], ["pickup", "pending", "2027-01-10"], ["hotel", "pending", "2027-01-10"], ["flight-out", "pending", "2027-01-17"]]);
  const booked = { id: "j1", kind: "flight-in" as const, title: "Flight", status: "booked" as const, date: "2027-01-09", time: null, place: null, detail: null, bring: null, updatedAt: "" };
  const again = careFromChoices({ trip, accepted: true, hospitalId: "h-a", hospitalName: "A", care: { hospitalId: "h-b", checkIn: "2027-01-10", checkOut: "2027-01-17" }, journey: [booked] });
  assert.deepEqual(again.care, {}, "the desk's hospital and dates stay");
  assert.ok(!again.items.some((item) => item.kind === "flight-in"), "a booked flight is left alone");
  // Once filled, nothing more to do.
  const filled = fill.items.map((item, index) => ({ ...item, id: `x${index}`, updatedAt: "" }));
  assert.equal(careFromChoices({ trip, accepted: true, hospitalId: "h-a", hospitalName: "A", care: fill.care, journey: filled }).items.length, 0);
  // Before they accept a price their own flight stays pending: a booked one would read as a yes.
  const early = careFromChoices({ trip: { ...trip, tickets: { in: "f1", out: "f2" } }, accepted: false, hospitalId: "h-a", hospitalName: "A", care: null, journey: [] });
  assert.ok(early.items.every((item) => item.status === "pending"));
  // No trip saved yet: the planner's defaults (a car, a hotel) are not their choices.
  assert.deepEqual(careFromChoices({ trip: null, accepted: false, hospitalId: "h-a", hospitalName: "A", care: null, journey: [] }), { care: { hospitalId: "h-a" }, items: [] });
}
// Flight details are kept only when they booked it themselves.
assert.equal(parseTrip({ flightBooking: "shifain", flightNumber: "HY421" }, TODAY, HOSPITALS).trip.flight.number, "");
// Shifain books: the city they fly from is kept, it is what we book from.
assert.equal(parseTrip({ flightBooking: "shifain", flightFrom: "Tashkent" }, TODAY, HOSPITALS).trip.flight.from, "Tashkent");
assert.match(tripSummary({ ...emptyTrip(), flightBooking: "shifain", flight: { from: "Tashkent", airline: "", number: "", arrivalTime: "" } }, null)[2], /Shifain to book from Tashkent/);

// The day-by-day plan: arrival, the plan's treatment days, departure.
const itinerary = [
  { day: "Day 1", title: "Consultation", detail: "Cardiologist" },
  { day: "Day 2", title: "Angiography", detail: "Day care" },
  { day: "Days 3–4", title: "Rest", detail: "Hotel" },
];
const dated = { ...emptyTrip(), arrivalDate: "2027-01-10", returnDate: "2027-01-15", cab: "daily" as const, flightBooking: "shifain" as const };
assert.equal(tripNights(dated), 5);
const days = tripDays(dated, itinerary);
assert.equal(days.length, 6, "5 nights: six days");
assert.deepEqual(days.map((day) => day.date), ["2027-01-10", "2027-01-11", "2027-01-12", "2027-01-13", "2027-01-14", "2027-01-15"]);
assert.deepEqual(days[0].steps.map((step) => step.kind), ["flight-in", "pickup", "hotel-in", "treatment"]);
assert.deepEqual(days[1].steps.map((step) => step.kind), ["car", "treatment"], "a daily car on hospital days");
assert.deepEqual(days.at(-1)!.steps.map((step) => step.kind), ["hotel-out", "drop", "flight-out"]);
assert.equal(days[0].steps[0].state, "arranged");
// Nothing chosen yet: dates unknown, the flight open, the car and the stay as the defaults say.
const blank = tripDays(emptyTrip(), []);
assert.equal(blank.length, 2);
assert.equal(blank[0].date, null);
assert.deepEqual(blank[0].steps.map((step) => [step.kind, step.state]), [["flight-in", "open"], ["pickup", "arranged"], ["hotel-in", "arranged"]]);
// No car, own stay: shown as not needed / their own, never dropped from the day.
const own = tripDays({ ...emptyTrip(), cab: "none", hotel: "self" }, itinerary);
assert.equal(own.length, 4, "no dates: the plan's last day, then the day home");
assert.deepEqual(own.at(-1)!.steps.map((step) => [step.kind, step.state]), [["hotel-out", "own"], ["drop", "off"], ["flight-out", "open"]]);

// The plan's package follows the choices; "decide later" leaves the flights line alone.
assert.deepEqual(packagesFromTrip(full.trip), { "airport-transfers": true, accommodation: true, interpreter: true, flights: false });
assert.deepEqual(packagesFromTrip({ ...emptyTrip(), cab: "none", hotel: "self" }), { "airport-transfers": false, accommodation: false, interpreter: false });
assert.equal(packagesFromTrip({ ...emptyTrip(), flightBooking: "shifain" }).flights, true);

// The coordinator's summary: plain lines, the hospital by name.
const summary = tripSummary(full.trip, "Medanta - The Medicity");
assert.equal(summary[0], "Hospital: Medanta - The Medicity");
assert.match(summary[2], /booked by the patient — Uzbekistan Airways HY421 from Tashkent lands 2027-01-10 05:55/);
assert.equal(summary.at(-1), "Note: Wheelchair at the airport");
assert.equal(tripSummary(emptyTrip(), null)[0], "Hospital: coordinator to recommend");

// Opening a case while signed in lands on the account's home, which shows the plan being prepared.
const src = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
assert.match(src("src/app/api/enquiry/route.ts"), /signedIn \? `\/\$\{locale\}\/portal\/patient\?case=\$\{record\._id\}&done=case`/);
assert.match(src("src/app/api/case/activate/route.ts"), /target = `\/\$\{locale\}\/portal\/patient\?case=\$\{record\._id\}&done=case`/);
const home = src("src/app/(site)/[locale]/portal/patient/(account)/page.tsx");
assert.match(home, /<CurrentStep app=\{app\}/, "the home opens with the step the case is on");
assert.match(src("src/components/patient-app/CurrentStep.tsx"), /step\.key === "reading" \? <PlanWaiting/, "which shows the plan being written, and refreshes when it is ready");
assert.match(home, /href\(app, "trip"\)/, "the home links to the trip draft");

console.log("trip: draft choices, package lines, summary and landing pass");
