import "server-only";

/**
 * A hospital's Google rating, read live from the Google Places API (New).
 *
 * Google's terms: the rating may not be cached or stored, only the place ID
 * may be kept, and it is shown with Google's attribution and a link back to
 * the listing. So the rating is fetched for each page view (the hospital
 * page renders per request) and never written to the database.
 * Pricing: rating, count and reviews bill as one Place Details "Enterprise +
 * Atmosphere" request. To spend as few as possible, the page asks for them
 * from the visitor's browser (crawlers that run no script cost nothing), robots
 * are refused, and one request serves both the header badge and the reviews.
 */

const API = "https://places.googleapis.com/v1";
const TIMEOUT_MS = 2500;

type GoogleRating = { rating: number; count: number; url: string | null };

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

export type GoogleReview = {
  author: string;
  authorUrl: string | null;
  rating: number | null;
  text: string;
  /** Google's own wording, such as "2 months ago", in the requested language. */
  when: string | null;
  url: string | null;
};

export type GooglePlaceSummary = GoogleRating & { reviews: GoogleReview[] };

/**
 * The live rating, review count and the reviews Google picks as most relevant
 * (up to five, in Google's order, never filtered). One request: the reviews
 * field bills the call as Place Details "Enterprise + Atmosphere".
 * Null when there is no key, no rating yet, or Google did not answer in time.
 */
export async function googlePlaceSummary(placeId: string | null | undefined, languageCode = "en"): Promise<GooglePlaceSummary | null> {
  const id = cleanPlaceId(placeId);
  if (!id) return null;
  const language = /^[a-z]{2}$/.test(languageCode) ? languageCode : "en";
  const data = (await call(`/places/${encodeURIComponent(id)}?languageCode=${language}`, { method: "GET" }, "rating,userRatingCount,googleMapsUri,reviews")) as {
    rating?: number;
    userRatingCount?: number;
    googleMapsUri?: string;
    reviews?: {
      rating?: number;
      text?: { text?: string };
      originalText?: { text?: string };
      relativePublishTimeDescription?: string;
      authorAttribution?: { displayName?: string; uri?: string };
      googleMapsUri?: string;
    }[];
  } | null;
  if (!data || typeof data.rating !== "number" || !data.userRatingCount) return null;
  const https = (value: unknown) => (typeof value === "string" && value.startsWith("https://") ? value : null);
  const reviews = (data.reviews ?? [])
    .map((review) => ({
      author: (review.authorAttribution?.displayName ?? "").trim(),
      authorUrl: https(review.authorAttribution?.uri),
      rating: typeof review.rating === "number" ? review.rating : null,
      text: (review.text?.text ?? review.originalText?.text ?? "").trim(),
      when: review.relativePublishTimeDescription ?? null,
      url: https(review.googleMapsUri),
    }))
    .filter((review) => review.author && review.text);
  return { rating: data.rating, count: data.userRatingCount, url: https(data.googleMapsUri), reviews };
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
