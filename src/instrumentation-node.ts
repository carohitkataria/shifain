import { installStructuredLogging } from "./lib/structured-log";
import { ensureReportStorage } from "./lib/reports";
import { ensureDraftsAllowed } from "./lib/case-rule";

installStructuredLogging();

if (process.env.MONGODB_URI) {
  await ensureReportStorage().catch((error) => console.error("[shifain] report storage check failed at start-up", error));
  await ensureDraftsAllowed().catch((error) => console.error("[shifain] case rule check failed at start-up", error));
}
