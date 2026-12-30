import { NextResponse } from "next/server";
import { deskActor } from "@/lib/desk";
import { noticesFor } from "@/lib/desk-notices";

export const dynamic = "force-dynamic";

/** What is waiting for whoever is signed in, for the bell and the bar to ask again without a page load. */
export async function GET() {
  const actor = await deskActor();
  if (!actor) return NextResponse.json({ error: "Sign in again." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ notices: await noticesFor(actor) }, { headers: { "Cache-Control": "no-store" } });
}
