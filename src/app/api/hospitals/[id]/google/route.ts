import { NextResponse, type NextRequest } from "next/server";
import { isDatabaseConfigured } from "@/lib/db";
import { listedHospital } from "@/lib/directory";
import { googlePlaceSummary, isGooglePlacesConfigured } from "@/lib/google-places";
import { allowHit } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-meta";
import { isRobot } from "@/lib/visitor-rules";

export const dynamic = "force-dynamic";

/**
 * GET /api/hospitals/:id/google?lang=en — a published hospital's live Google
 * rating and top reviews, asked for by its page in the visitor's browser.
 * Each answer is a paid Google request, so robots get nothing, each visitor a
 * few a minute, and the whole site a ceiling an hour. Never cached: Google's
 * terms allow storing only the place ID.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const none = () => new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  if (!isDatabaseConfigured() || !isGooglePlacesConfigured()) return none();
  if (isRobot(request.headers.get("user-agent") ?? "")) return none();
  const ip = clientIpFrom(request.headers);
  if (!allowHit(`google-place:${ip}`, 10, 60_000) || !allowHit("google-place:site", 1_000, 60 * 60_000)) return none();

  const { id } = await params;
  const hospital = await listedHospital(id).catch(() => null);
  if (!hospital?.googlePlaceId) return none();
  const lang = request.nextUrl.searchParams.get("lang");
  const summary = await googlePlaceSummary(hospital.googlePlaceId, lang === "ru" ? "ru" : lang === "uz" || lang === "oz" ? "uz" : "en");
  if (!summary) return none();
  return NextResponse.json(summary, { headers: { "Cache-Control": "no-store" } });
}
