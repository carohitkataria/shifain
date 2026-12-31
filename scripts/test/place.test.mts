/** Which hospital is nearer: by city for a patient in India, by airport for one abroad. */
import assert from "node:assert/strict";
import { COUNTRIES } from "../../src/lib/countries.ts";
import { GATEWAYS, distanceTo, kmBetween } from "../../src/lib/place-rules.ts";

for (const country of COUNTRIES) assert.ok(GATEWAYS[country.code], `${country.name} has a gateway`);
assert.ok(Math.abs(kmBetween([28.61, 77.21], [19.08, 72.88]) - 1150) < 25, "Delhi to Mumbai");

const at = (city: string) => ({ city });
const nearest = (patient: { country: string; city?: string }, cities: string[]) =>
  [...cities].sort((a, b) => distanceTo(at(a), patient)! - distanceTo(at(b), patient)!)[0];
const all = ["Delhi", "Mumbai", "Chennai", "Kolkata", "Bangalore"];
assert.equal(nearest({ country: "Uzbekistan" }, all), "Delhi");
assert.equal(nearest({ country: "Oman" }, all), "Mumbai");
assert.equal(nearest({ country: "Bangladesh" }, all), "Kolkata");
assert.equal(nearest({ country: "Sri Lanka" }, all), "Chennai");

// From abroad, hospitals served by one airport are equally near; inside India the city decides.
assert.equal(distanceTo(at("Gurgaon"), { country: "Uzbekistan" }), distanceTo(at("Delhi"), { country: "Uzbekistan" }));
assert.equal(nearest({ country: "India", city: "Gurugram " }, ["Delhi", "Gurgaon"]), "Gurgaon");
assert.equal(nearest({ country: "India", city: "Patna" }, all), "Kolkata");
assert.equal(distanceTo({ city: "Delhi", lat: 28.59, lng: 77.05 }, { country: "India", city: "delhi" }), 16);

// Not known: no distance, so nothing is moved by a guess.
assert.equal(distanceTo(at("Delhi"), { country: "India" }), null);
assert.equal(distanceTo(at("Delhi"), { country: "Other" }), null);
assert.equal(distanceTo(at("Nowhere"), { country: "Uzbekistan" }), null);
console.log("place: ok");
