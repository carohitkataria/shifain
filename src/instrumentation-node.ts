import { installStructuredLogging } from "./lib/structured-log";
import { ensureReportStorage } from "./lib/reports";

installStructuredLogging();

if (process.env.MONGODB_URI) {
  await ensureReportStorage().catch((error) => console.error("[shifain] report storage check failed at start-up", error));
}
