/** A hospital's Google Maps links: only real Maps links are kept, and the page always has one. */
import assert from "node:assert/strict";
import { googleMapsLink, mapQuery, mapsLinks } from "../../src/lib/maps-rules.ts";

assert.equal(googleMapsLink("https://maps.app.goo.gl/AbC123xyz"), "https://maps.app.goo.gl/AbC123xyz");
assert.equal(googleMapsLink(" https://www.google.com/maps/place/Medanta/@28.43,77.04,17z#x "), "https://www.google.com/maps/place/Medanta/@28.43,77.04,17z");
assert.equal(googleMapsLink("https://g.page/r/CXyz/review"), "https://g.page/r/CXyz/review");
assert.equal(googleMapsLink("https://www.google.com/search?q=medanta"), null, "a Google search is not a Maps link");
assert.equal(googleMapsLink("http://maps.app.goo.gl/AbC"), null, "https only");
assert.equal(googleMapsLink("https://maps.app.goo.gl.evil.example/AbC"), null);
assert.equal(googleMapsLink("javascript:alert(1)"), null);
assert.equal(googleMapsLink(""), null);

const medanta = { name: "Medanta - The Medicity", address: "CH Baktawar Singh Road, Sector 38", city: "Gurugram", state: "Haryana", country: "India" };
assert.equal(mapQuery(medanta), "Medanta - The Medicity, CH Baktawar Singh Road, Sector 38, Gurugram, Haryana, India");
assert.equal(mapQuery({ ...medanta, lat: 28.43, lng: 77.04 }), "28.43,77.04");

const plain = mapsLinks(medanta);
assert.equal(plain.hasProfile, false);
assert.match(plain.profile, /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=Medanta/);
assert.match(plain.directions, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=Medanta/);
assert.match(plain.embed, /output=embed$/);
const linked = mapsLinks({ ...medanta, googleMapsUrl: "https://maps.app.goo.gl/AbC123xyz" });
assert.equal(linked.hasProfile, true);
assert.equal(linked.profile, "https://maps.app.goo.gl/AbC123xyz", "the Business Profile itself once the desk pasted it");
assert.equal(mapsLinks({ ...medanta, googleMapsUrl: "https://evil.example" }).hasProfile, false);

console.log("maps: Business Profile links only, search fallback, directions and embed pass");
