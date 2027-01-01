/**
 * In production every console line becomes one JSON object on one line, with
 * a severity, a time and the message (an error's stack included), so the
 * server's logs can be searched and filtered (Google Cloud Logging reads
 * "severity" and "message" directly). Locally, logs stay as they were.
 */
import { format } from "node:util";
import { withoutKeys } from "./ai/failure-rules";

const SEVERITY = { log: "INFO", info: "INFO", warn: "WARNING", error: "ERROR", debug: "DEBUG" } as const;

/** One log line as JSON. Pure, for the test. */
export function jsonLine(level: keyof typeof SEVERITY, args: unknown[], now = new Date()): string {
  const error = args.find((arg): arg is Error => arg instanceof Error);
  const message = withoutKeys(format(...args.map((arg) => (arg instanceof Error ? (arg.stack ?? arg.message) : arg))));
  const scope = typeof args[0] === "string" ? /^\[([a-z0-9 -]+)\]/i.exec(args[0])?.[1] ?? null : null;
  return JSON.stringify({ severity: SEVERITY[level], time: now.toISOString(), message, ...(scope ? { scope } : {}), ...(error ? { error: error.name } : {}) });
}

let installed = false;

export function installStructuredLogging(): void {
  if (installed || process.env.NODE_ENV !== "production" || process.env.LOG_FORMAT === "text") return;
  installed = true;
  for (const level of Object.keys(SEVERITY) as (keyof typeof SEVERITY)[]) {
    const stream = level === "warn" || level === "error" ? process.stderr : process.stdout;
    console[level] = (...args: unknown[]) => {
      stream.write(`${jsonLine(level, args)}\n`);
    };
  }
}
