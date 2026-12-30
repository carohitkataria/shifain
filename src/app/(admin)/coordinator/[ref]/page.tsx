import { notFound, redirect } from "next/navigation";
import { CareDesk } from "@/components/desk/CareDesk";
import { deskActor, deskCase } from "@/lib/desk";
import { Box, Note, btn } from "@/components/console/ui";
import { freeCase } from "@/lib/queue";
import { takeAction } from "@/lib/queue-actions";
import { TAKE_WITHIN_MIN } from "@/lib/queue-rules";
import { CoordinatorShell } from "../CoordinatorShell";

export const dynamic = "force-dynamic";

export default async function CoordinatorCase({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<{ done?: string }> }) {
  const actor = await deskActor();
  if (!actor) redirect("/admin/login");
  const { ref } = await params;
  // The owner has the same desk inside the console.
  if (actor.kind === "admin") redirect(`/admin/cases/${encodeURIComponent(ref)}`);
  const { done } = await searchParams;
  const found = await deskCase(ref);
  if (!found) {
    const free = await freeCase(ref);
    if (free) return <Preview item={free} />;
    // A link from an alert that somebody else was quicker to open.
    if (/^[A-Za-z0-9-]+$/.test(ref)) redirect(`/coordinator?done=${encodeURIComponent("Someone else holds that case, or it is closed")}`);
    notFound();
  }
  return (
    <CoordinatorShell title={found.record.patient.name} sub={found.record._id} back="/coordinator">
      <CareDesk record={found.record} actor={found.actor} back={`/coordinator/${found.record._id}`} done={done} />
    </CoordinatorShell>
  );
}

/** A case nobody holds: enough to decide on it. The reports, the number and the full name open when it is taken. */
function Preview({ item }: { item: NonNullable<Awaited<ReturnType<typeof freeCase>>> }) {
  const facts: [string, string][] = [
    ["Patient", item.name],
    ["From", item.country || "Not known yet"],
    ["Needs", item.need || "Not known yet"],
    ["Site language", ({ en: "English", ru: "Russian", uz: "Uzbek" } as Record<string, string>)[item.locale] ?? item.locale],
    ["Reports", item.files ? `${item.files} sent` : "None yet"],
  ];
  return (
    <CoordinatorShell title={item.draft ? "Unfinished form" : "New case"} sub={item.id} back="/coordinator">
      <Box className="max-w-xl">
        {item.flag ? <Note tone="red" icon="alert">The reports show urgent signs. Whoever takes this calls straight away.</Note> : null}
        {item.draft ? <Note icon="clock">They stopped before finishing and agreed to be contacted.</Note> : null}
        <dl className="my-3 grid grid-cols-[110px_1fr] gap-x-3 gap-y-2 text-[13.5px]">
          {facts.map(([name, value]) => (
            <div key={name} className="contents">
              <dt className="text-ink-muted">{name}</dt>
              <dd className="font-semibold text-ink">{value}</dd>
            </div>
          ))}
        </dl>
        <form action={takeAction} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="id" value={item.id} />
          <button className={btn.primary}>Take it</button>
          <span className="text-xs text-ink-muted">The number and reports open once it is yours. New cases should be taken within {TAKE_WITHIN_MIN} minutes.</span>
        </form>
      </Box>
    </CoordinatorShell>
  );
}
