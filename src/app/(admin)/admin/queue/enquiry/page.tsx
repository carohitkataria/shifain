import { redirect } from "next/navigation";
import { ConsoleShell } from "@/components/console/ConsoleShell";
import { EnquiryDesk } from "@/components/queue/EnquiryDesk";
import { isAuthenticated } from "@/lib/auth";
import { notOwnerHref } from "@/lib/desk";
import { findEnquiry } from "@/lib/enquiries";

export const dynamic = "force-dynamic";

export default async function OwnerEnquiry({ searchParams }: { searchParams: Promise<{ key?: string }> }) {
  if (!(await isAuthenticated())) redirect(await notOwnerHref());
  const item = await findEnquiry((await searchParams).key ?? "");
  if (!item) redirect(`/admin/queue?done=${encodeURIComponent("This enquiry is no longer open")}`);
  return (
    <ConsoleShell title={item.name || item.phone || "A visitor"}>
      <EnquiryDesk item={item} actor={{ kind: "admin", name: "" }} back={`/admin/queue/enquiry?key=${encodeURIComponent(item.key)}`} />
    </ConsoleShell>
  );
}
