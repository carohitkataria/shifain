import Link from "next/link";
import { redirect } from "next/navigation";
import { CIcon } from "@/components/console/CIcon";
import { NavToggle } from "@/components/console/nav-client";
import { Bell, NoticeBar, NoticeProvider } from "@/components/console/notices-client";
import { SideNav, navState } from "@/components/console/SideNav";
import { deskActor } from "@/lib/desk";
import { coordinatorDesk, type DeskRow } from "@/lib/desk-notices";
import { noticesFor, queueCount } from "@/lib/queue";
import { Toast } from "@/components/console/client";
import { addDays, isHere } from "@/lib/console";
import { indiaToday } from "@/lib/patient-app";
import { coordinatorLogoutAction } from "./actions";

/** The coordinator's lists: each one a question they ask during the day. */
export const VIEWS = [
  { id: "today", label: "Queue", icon: "list" },
  { id: "arriving", label: "Arriving soon", icon: "plane" },
  { id: "here", label: "In India", icon: "pin" },
  { id: "all", label: "All patients", icon: "users" },
  { id: "closed", label: "Closed", icon: "check" },
] as const;
export type ViewId = (typeof VIEWS)[number]["id"];
export const viewHref = (id: ViewId) => (id === "today" ? "/coordinator" : `/coordinator?view=${id}`);

export function inView(row: DeskRow, view: ViewId, today = indiaToday()): boolean {
  const closed = row.record.status === "closed";
  if (view === "closed") return closed;
  if (closed) return false;
  if (view === "here") return isHere(row.record, today);
  if (view === "arriving") return Boolean(row.arrival && row.arrival > today && row.arrival <= addDays(today, 14));
  return true;
}

/** The coordinator's frame: the same menu, bell and bar as the owner console, holding only their own patients. */
export async function CoordinatorShell({ title, sub, view, back, done, children }: { title: string; sub?: string; view?: ViewId; back?: string; done?: string | null; children: React.ReactNode }) {
  const actor = await deskActor();
  if (!actor || actor.kind !== "coordinator") redirect("/admin/login");
  const [rows, notices, nav, queue] = await Promise.all([coordinatorDesk(actor.user._id), noticesFor(actor), navState(), queueCount(actor)]);
  const items = VIEWS.map((item) => ({
    id: item.id,
    label: item.label,
    icon: item.icon,
    href: viewHref(item.id),
    on: item.id === view,
    count: item.id === "today" ? queue : item.id === "closed" ? 0 : rows.filter((row) => inView(row, item.id)).length,
    hot: item.id === "today",
  }));
  return (
    <NoticeProvider initial={notices}>
      <div id="console-root" data-nav={nav} className="console min-h-screen bg-[#f6f6fb] text-[14px] text-ink">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[90] focus:rounded-lg focus:bg-ink focus:px-3 focus:py-2 focus:text-white">
          Skip to the page
        </a>
        <SideNav home="/coordinator" brand="Shifain" items={items} signOut={coordinatorLogoutAction} />
        <div className="min-h-screen md:ml-[var(--nav)]">
          <header className="sticky top-0 z-30 border-b border-line bg-white">
            <div className="flex h-[var(--bar)] items-center gap-1 px-2 md:px-3">
              <NavToggle initial={nav} />
              {back ? (
                <Link href={back} aria-label="Back to my patients" title="Back to my patients" className="c-icon grid">
                  <CIcon name="chev-l" size={20} />
                </Link>
              ) : null}
              <div className="min-w-0 flex-1 px-1.5">
                <h1 className="truncate text-[15px] font-extrabold leading-tight text-ink">{title}</h1>
                <p className="truncate text-xs text-ink-muted">{sub ?? actor.name}</p>
              </div>
              <Bell href="/coordinator" className="c-icon grid" />
              <form action={coordinatorLogoutAction} className="md:hidden">
                <button aria-label="Sign out" title="Sign out" className="c-icon grid">
                  <CIcon name="logout" size={18} />
                </button>
              </form>
            </div>
            <NoticeBar />
          </header>
          <main id="main" className="mx-auto max-w-[1600px] px-4 pb-28 pt-4 md:px-5 md:pb-12">
            {children}
          </main>
        </div>
        <nav className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-line bg-white px-1.5 pb-[calc(8px+env(safe-area-inset-bottom))] pt-1.5 md:hidden" aria-label="Main">
          {items
            .filter((item) => item.id !== "closed")
            .map((item) => (
              <Link key={item.id} href={item.href} aria-current={item.on ? "page" : undefined} className={`flex flex-1 flex-col items-center gap-[3px] py-1 text-[10.5px] font-bold ${item.on ? "text-brand" : "text-ink-muted"}`}>
                <span className="relative">
                  <CIcon name={item.icon} size={20} />
                  {item.hot && item.count ? <span className="c-dot">{item.count > 99 ? "99+" : item.count}</span> : null}
                </span>
                {item.label}
              </Link>
            ))}
        </nav>
        <Toast message={done ?? null} />
      </div>
    </NoticeProvider>
  );
}
