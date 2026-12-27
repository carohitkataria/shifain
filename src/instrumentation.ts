import type { Instrumentation } from "next";

/**
 * Runs once when the server starts. Uploaded reports are kept for good, so a
 * database set up by an older version (which deleted them after thirty days)
 * has that rule taken away here, before anyone uploads anything. In
 * production, log lines become one JSON object each (see structured-log.ts).
 */
export async function register() {
  // Written as one `if` so the edge bundle drops the database code entirely.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation-node");
  }
}

/**
 * Every error Next.js catches on the server (a page, a route handler, a
 * server action) goes to the error log, which groups it, shows it under
 * Settings → Errors and emails the owner (see error-log.ts).
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { recordError } = await import("./lib/error-log");
  await recordError({ error, path: request.path, where: `${request.method} ${context.routePath}`, kind: context.routeType, source: "server" });
};
