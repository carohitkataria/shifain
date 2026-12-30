import { redirect } from "next/navigation";
import { ConsoleShell } from "@/components/console/ConsoleShell";
import { Box } from "@/components/console/ui";
import { NotConfigured } from "@/components/admin/Panel";
import { Queue } from "@/components/queue/Queue";
import { isAuthenticated } from "@/lib/auth";
import { consoleCoordinators } from "@/lib/console";
import { isDatabaseConfigured } from "@/lib/db";
import { notOwnerHref } from "@/lib/desk";
import { queueFor, queueNow } from "@/lib/queue";
import { QUEUE_VIEWS } from "@/lib/queue-rules";

export const dynamic = "force-dynamic";

/** Everything the desk has to do, for every coordinator, one line per patient. */
export default async function QueuePage({ searchParams }: { searchParams: Promise<{ q?: string; who?: string }> }) {
  if (!(await isAuthenticated())) redirect(await notOwnerHref());
  const { q, who } = await searchParams;
  const actor = { kind: "admin" as const, name: "" };
  const [rows, team] = await Promise.all([queueFor(actor), consoleCoordinators()]);
  return (
    <ConsoleShell title="Queue">
      {!isDatabaseConfigured() && <NotConfigured />}
      <Box>
        <Queue rows={rows} actor={actor} team={team} view={QUEUE_VIEWS.find((item) => item === q) ?? "now"} who={team.some((item) => item._id === who) ? who : null} path="/admin/queue" now={queueNow()} />
      </Box>
    </ConsoleShell>
  );
}
