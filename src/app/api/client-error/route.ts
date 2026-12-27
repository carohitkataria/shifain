import { NextResponse, type NextRequest } from "next/server";
import { recordError } from "@/lib/error-log";
import { allowHit } from "@/lib/rate-limit";
import { clientIpFrom, isAllowedHost } from "@/lib/request-meta";
import { isRobot } from "@/lib/visitor-rules";

/**
 * POST /api/client-error { message, digest, path, boundary } — a page that
 * crashed in a visitor's browser says so (the error screens send it), so it
 * shows under Settings → Errors next to server errors. Always 204; robots,
 * other sites and floods are dropped quietly.
 */
export async function POST(request: NextRequest) {
  const done = new NextResponse(null, { status: 204 });
  if (isRobot(request.headers.get("user-agent") ?? "")) return done;
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (!isAllowedHost(new URL(origin).host)) return done;
    } catch {
      return done;
    }
  }
  const ip = clientIpFrom(request.headers);
  if (!allowHit(`client-error:${ip}`, 5, 10 * 60_000) || !allowHit("client-error:site", 200, 60 * 60_000)) return done;
  const body = (await request.json().catch(() => null)) as { message?: unknown; digest?: unknown; path?: unknown; boundary?: unknown } | null;
  if (!body) return done;
  const error = Object.assign(new Error(String(body.message ?? "Page crashed").slice(0, 500)), { digest: body.digest ? String(body.digest).slice(0, 40) : undefined });
  error.stack = undefined;
  const boundary = String(body.boundary ?? "page").slice(0, 20);
  await recordError({ error, path: String(body.path ?? "/"), where: `browser ${boundary}`, source: "browser", kind: boundary });
  return done;
}
