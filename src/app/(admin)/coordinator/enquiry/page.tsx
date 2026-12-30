import { redirect } from "next/navigation";
import { EnquiryDesk } from "@/components/queue/EnquiryDesk";
import { deskActor, deskCase } from "@/lib/desk";
import { findEnquiry } from "@/lib/enquiries";
import { shortName } from "@/lib/queue-rules";
import { CoordinatorShell } from "../CoordinatorShell";

export const dynamic = "force-dynamic";

export default async function CoordinatorEnquiry({ searchParams }: { searchParams: Promise<{ key?: string; done?: string }> }) {
  const actor = await deskActor();
  const { key = "", done } = await searchParams;
  if (!actor) redirect("/admin/login");
  if (actor.kind === "admin") redirect(`/admin/queue/enquiry?key=${encodeURIComponent(key)}`);
  const item = await findEnquiry(key);
  const holder = item?.hold?.coordinatorId ?? null;
  // A chat that belongs to a case follows the case; anything else must be free or theirs.
  const ofCase = item?.caseReference && !holder ? Boolean(await deskCase(item.caseReference)) : false;
  const mine = holder === actor.user._id || ofCase;
  const free = Boolean(item?.label && !holder && !item.caseReference);
  if (!item || (!mine && !free)) redirect(`/coordinator?done=${encodeURIComponent("Someone else holds that, or it is closed")}`);
  return (
    <CoordinatorShell title={mine ? item.name || item.phone || "A visitor" : item.name ? shortName(item.name) : "A visitor"} back="/coordinator" done={done}>
      <EnquiryDesk item={item} actor={actor} back={`/coordinator/enquiry?key=${encodeURIComponent(item.key)}`} preview={!mine} />
    </CoordinatorShell>
  );
}
