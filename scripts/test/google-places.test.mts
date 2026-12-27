/**
 * The live Google rating: read with only the fields shown, never when no key
 * or place is set, and nothing shown when Google gives no rating or fails.
 */
import assert from "node:assert/strict";
const places = await import("../../src/lib/google-places.ts");

const realFetch = globalThis.fetch;
const calls: { url: string; init: RequestInit }[] = [];
let reply: () => Response = () => new Response("{}");
globalThis.fetch = (async (url: string, init: RequestInit) => {
  calls.push({ url, init });
  return reply();
}) as typeof fetch;

assert.equal(places.cleanPlaceId(" ChIJ2b1sPZYZDTkR6bMcq4fJgTc "), "ChIJ2b1sPZYZDTkR6bMcq4fJgTc");
assert.equal(places.cleanPlaceId("ChIJ/../../x"), null, "nothing that could change the request path");
assert.equal(places.cleanPlaceId(""), null);

// No key: nothing is asked of Google.
delete process.env.GOOGLE_PLACES_API_KEY;
assert.equal(places.isGooglePlacesConfigured(), false);
assert.equal(await places.googlePlaceSummary("ChIJ2b1sPZYZDTkR6bMcq4fJgTc"), null);
assert.equal(calls.length, 0);

process.env.GOOGLE_PLACES_API_KEY = "test-key";
assert.equal(await places.googlePlaceSummary(null), null, "no place ID: no call");
assert.equal(calls.length, 0);

reply = () =>
  Response.json({
    rating: 4.6,
    userRatingCount: 2345,
    googleMapsUri: "https://maps.google.com/?cid=1",
    reviews: [
      { rating: 5, text: { text: "Kind staff and clear bills." }, relativePublishTimeDescription: "2 months ago", authorAttribution: { displayName: "Aziz K.", uri: "https://www.google.com/maps/contrib/1" }, googleMapsUri: "https://www.google.com/maps/reviews/1" },
      { rating: 3, text: { text: "Long wait at admission." }, authorAttribution: { displayName: "Dilnoza", uri: "javascript:alert(1)" } },
      { rating: 4, text: { text: "" }, authorAttribution: { displayName: "Empty" } },
    ],
  });
const summary = await places.googlePlaceSummary("ChIJ2b1sPZYZDTkR6bMcq4fJgTc", "ru");
assert.equal(summary?.rating, 4.6);
assert.equal(summary?.count, 2345);
assert.equal(summary?.url, "https://maps.google.com/?cid=1");
assert.deepEqual(summary?.reviews, [
  { author: "Aziz K.", authorUrl: "https://www.google.com/maps/contrib/1", rating: 5, text: "Kind staff and clear bills.", when: "2 months ago", url: "https://www.google.com/maps/reviews/1" },
  { author: "Dilnoza", authorUrl: null, rating: 3, text: "Long wait at admission.", when: null, url: null },
], "Google's order kept, the low rating too; only https links; empty reviews dropped");
const [details] = calls;
assert.equal(details.url, "https://places.googleapis.com/v1/places/ChIJ2b1sPZYZDTkR6bMcq4fJgTc?languageCode=ru");
const headers = details.init.headers as Record<string, string>;
assert.equal(headers["X-Goog-FieldMask"], "rating,userRatingCount,googleMapsUri,reviews", "one request for the badge and the reviews");
assert.equal(headers["X-Goog-Api-Key"], "test-key");
assert.equal(details.init.cache, "no-store", "never cached");
assert.match((await (places.googlePlaceSummary("ChIJ2b1sPZYZDTkR6bMcq4fJgTc", "../x"), calls.at(-1)!.url)), /languageCode=en$/, "odd languages fall back to English");

reply = () => Response.json({});
assert.equal(await places.googlePlaceSummary("ChIJ2b1sPZYZDTkR6bMcq4fJgTc"), null, "no rating yet: nothing shown");
reply = () => new Response("quota", { status: 429 });
const quiet = console.error;
console.error = () => {};
assert.equal(await places.googlePlaceSummary("ChIJ2b1sPZYZDTkR6bMcq4fJgTc"), null, "Google refuses: the page still renders");
console.error = quiet;

calls.length = 0;
reply = () => Response.json({ places: [{ id: "ChIJ2b1sPZYZDTkR6bMcq4fJgTc", displayName: { text: "Medanta - The Medicity" } }] });
assert.deepEqual(await places.findPlace("Medanta, Gurugram, India"), { id: "ChIJ2b1sPZYZDTkR6bMcq4fJgTc", name: "Medanta - The Medicity" });
assert.equal(calls[0].url, "https://places.googleapis.com/v1/places:searchText");
assert.equal((calls[0].init.headers as Record<string, string>)["X-Goog-FieldMask"], "places.id,places.displayName");

globalThis.fetch = realFetch;
console.log("google places: live rating and reviews in one request, never cached, quiet on failure, place lookup pass");
