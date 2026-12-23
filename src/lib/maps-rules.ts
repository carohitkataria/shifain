/**
 * A hospital's place on Google Maps: its Business Profile link, when the desk
 * has pasted one, else a search by name and address. Pure; tested in
 * scripts/test/maps.test.mts. Ratings and reviews stay on Google: the site
 * links to the profile and never shows its stars.
 */

/** Hosts a Google Maps / Business Profile share link lives on. */
const MAPS_HOSTS = new Set(["maps.app.goo.gl", "goo.gl", "g.page", "g.co", "maps.google.com", "www.google.com", "google.com", "business.google.com"]);

/** A pasted Google Maps or Business Profile link, cleaned; null when it is anything else. */
export function googleMapsLink(value: string | null | undefined): string | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !MAPS_HOSTS.has(url.hostname.toLowerCase())) return null;
  const host = url.hostname.toLowerCase();
  // google.com and goo.gl carry much more than Maps: only their Maps paths.
  if ((host === "www.google.com" || host === "google.com") && !url.pathname.startsWith("/maps")) return null;
  if (host === "goo.gl" && !url.pathname.startsWith("/maps")) return null;
  if (host === "g.co" && !url.pathname.startsWith("/kgs")) return null;
  url.hash = "";
  return url.toString().slice(0, 600);
}

type Place = { name: string; address?: string | null; city?: string | null; state?: string | null; pincode?: string | null; country?: string | null; lat?: number | null; lng?: number | null; googleMapsUrl?: string | null };

/** What to search Google Maps for: the coordinates when known, else the name with its address. */
export function mapQuery(place: Place): string {
  if (place.lat != null && place.lng != null) return `${place.lat},${place.lng}`;
  const line = [place.address, place.city, place.state, place.pincode, place.country].filter(Boolean).join(", ");
  return line.toLowerCase().includes(place.name.toLowerCase()) ? line : [place.name, line].filter(Boolean).join(", ");
}

/** The links a hospital page shows: the profile (or a search), directions, and the embedded map. */
export function mapsLinks(place: Place): { profile: string; directions: string; embed: string; hasProfile: boolean } {
  const query = mapQuery(place);
  // The embed finds the business by name, so its card shows rather than a bare pin.
  const embedQuery = [place.name, place.city, place.country].filter(Boolean).join(", ");
  const profile = googleMapsLink(place.googleMapsUrl);
  return {
    profile: profile ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
    directions: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place.lat != null && place.lng != null ? query : embedQuery)}`,
    embed: `https://maps.google.com/maps?q=${encodeURIComponent(embedQuery || query)}&z=15&output=embed`,
    hasProfile: Boolean(profile),
  };
}
