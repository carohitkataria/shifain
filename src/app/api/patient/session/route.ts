import { NextResponse } from "next/server";
import { currentPatient } from "../../../../lib/patient-auth";

export const dynamic = "force-dynamic";

/**
 * Whether a patient is signed in on this browser, for the site header on
 * pages that are the same for everyone (they are cached, so they cannot know).
 * Says nothing else about who it is.
 */
export async function GET() {
  const identity = await currentPatient().catch(() => null);
  return NextResponse.json({ signedIn: Boolean(identity) }, { headers: { "Cache-Control": "private, no-store" } });
}
