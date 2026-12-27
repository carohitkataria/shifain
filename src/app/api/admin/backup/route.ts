import { NextResponse, type NextRequest } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { getDb, isDatabaseConfigured } from "@/lib/db";
import { audit } from "@/lib/audit";
import { backupText } from "@/lib/backup";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/backup?media=1 — the whole database as one gzipped file
 * (MongoDB Extended JSON, so dates, binary images and ids survive), for the
 * owner to keep on Google Drive or anywhere else. Streamed a collection at a
 * time, so a large database never sits in the server's memory. With media=0,
 * stored images and report files are left out to keep the file small.
 * Restore with: npm run db:restore -- <file> (see scripts/db/restore-backup.mjs).
 */
export async function GET(request: NextRequest) {
  if (!(await isAuthenticated())) return new NextResponse("Not found", { status: 404 });
  if (!isDatabaseConfigured()) return new NextResponse("No database is configured.", { status: 503 });
  const withMedia = request.nextUrl.searchParams.get("media") !== "0";
  const db = await getDb();
  const now = new Date();
  const encoder = new TextEncoder();
  const pieces = backupText(db, { withFiles: withMedia, now });
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await pieces.next();
        if (next.done) controller.close();
        else controller.enqueue(encoder.encode(next.value));
      } catch (error) {
        console.error("[shifain] backup failed part-way", error);
        controller.error(error);
      }
    },
  });
  const stamp = now.toISOString();

  await audit({ session: "admin", method: "action:backup-download", reference: withMedia ? "with media" : "without media", result: "ok", ip: null });
  const gzipped = body.pipeThrough(new CompressionStream("gzip") as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);
  return new NextResponse(gzipped, {
    headers: {
      "Content-Type": "application/gzip",
      "Content-Disposition": `attachment; filename="shifain-backup-${stamp.slice(0, 16).replace(/[:T]/g, "-")}.json.gz"`,
      "Cache-Control": "no-store, private",
    },
  });
}
