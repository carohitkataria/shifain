import { installStructuredLogging } from "./lib/structured-log";
import { ensureReportStorage, removeUnconsentedReports } from "./lib/reports";
import { ensureDraftsAllowed } from "./lib/case-rule";

installStructuredLogging();

if (process.env.MONGODB_URI) {
  await ensureReportStorage().catch((error) => console.error("[shifain] report storage check failed at start-up", error));
  await ensureDraftsAllowed().catch((error) => console.error("[shifain] case rule check failed at start-up", error));
  // Once at start-up and then daily: files of unfinished requests kept without consent go after 30 days.
  const clean = () => removeUnconsentedReports().catch((error) => console.error("[shifain] could not remove files kept without consent", error));
  void clean();
  setInterval(clean, 24 * 60 * 60_000).unref();
}
