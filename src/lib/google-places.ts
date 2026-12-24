import "server-only";

/**
 * A hospital's Google rating, read live from the Google Places API (New).
 *
 * Google's terms: the rating may not be cached or stored, only the place ID
 * may be kept, and it is shown with Google's attribution and a link back to
 * the listing. So the rating is fetched for each page view (the hospital
 * page renders per request) and never written to the database.
 * Pricing: rating and userRatingCount bill as a Place Details "Enterprise"
 * request; finding a place ID by name is a Text Search "IDs only" request.
 */

const API = "https://places.googleapis.com/v1";
const TIMEOUT_MS = 2500;

export type GoogleRating = { rating: number; count: number; url: string | null };

export function isGooglePlacesConfigured(): boolean {
  return Boolean(process.env.GOOGLE_PLACES_API_KEY);
}

/** A Google place ID: letters, digits, "_" and "-". */
export function cleanPlaceId(value: string | null | undefined): string | null {
  const id = (value ?? "").trim();
  return /^[A-Za-z0-9_-]{10,300}$/.test(id) ? id : null;
}

async function call(path: string, init: RequestInit, fieldMask: string): Promise<unknown | null> {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) return null;
  try {
    const response = await fetch(`${API}${path}`, {
      ...init,
      headers: { ...(init.headers ?? {}), "X-Goog-Api-Key": key, "X-Goog-FieldMask": fieldMask },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      console.error("[shifain] Google Places refused", response.status, (await response.text()).slice(0, 300));
      return null;
    }
    return await response.json();
  } catch (error) {
    console.error("[shifain] Google Places unreachable", error);
    return null;
  }
}

/** The live rating of a place, or null (no key, no rating yet, or Google did not answer in time). */
export async function googleRating(placeId: string | null | undefined): Promise<GoogleRating | null> {
  const id = cleanPlaceId(placeId);
  if (!id) return null;
  const data = (await call(`/places/${encodeURIComponent(id)}`, { method: "GET" }, "rating,userRatingCount,googleMapsUri")) as {
    rating?: number;
    userRatingCount?: number;
    googleMapsUri?: string;
  } | null;
  if (!data || typeof data.rating !== "number" || !data.userRatingCount) return null;
  return { rating: data.rating, count: data.userRatingCount, url: typeof data.googleMapsUri === "string" ? data.googleMapsUri : null };
}

/** Finds a hospital's place on Google by name and address: its ID and the name Google has for it. */
export async function findPlace(query: string): Promise<{ id: string; name: string } | null> {
  if (!query.trim()) return null;
  const data = (await call(
    "/places:searchText",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ textQuery: query.slice(0, 300), pageSize: 1 }) },
    "places.id,places.displayName",
  )) as { places?: { id?: string; displayName?: { text?: string } }[] } | null;
  const first = data?.places?.[0];
  const id = cleanPlaceId(first?.id);
  return id ? { id, name: first?.displayName?.text ?? "" } : null;
}
