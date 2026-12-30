import Link from "next/link";
import { headers } from "next/headers";
import { ADMIN_URL_HEADER, withDrawer } from "@/lib/console-url";
import { badges } from "@/lib/console";
import { noticesFor, queueCount } from "@/lib/queue";
import { currentActor } from "@/lib/onboarding";
import { CIcon } from "./CIcon";
import { SearchKey, Toast } from "./client";
import { DropMenu, NavToggle } from "./nav-client";
import { Bell, NoticeBar, NoticeProvider } from "./notices-client";
import { SideNav, navState } from "./SideNav";
import { DrawerHost } from "./drawers";
import { SECTIONS, sectionOf, tabOn } from "./sections";
import { Greet, Tabs } from "./ui";
import { logoutAction } from "@/app/(admin)/admin/actions";

/** The page the console is on, query included, as the middleware passed it. */
export async function consoleUrl(): Promise<string> {
  const value = (await headers()).get(ADMIN_URL_HEADER);
  return value && value.startsWith("/admin") ? value : "/admin";
}

const QUICK = [
  { d: "new-case", tip: "New case", icon: "case" },
  { d: "lead", tip: "New lead", icon: "user-plus" },
  { d: "ride", tip: "Book a ride", icon: "car" },
  { d: "upload", tip: "Upload reports", icon: "upload" },
  { d: "broadcast", tip: "Broadcast", icon: "megaphone" },
];

const menuRow = "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-semibold text-ink-soft hover:bg-surface-muted hover:text-ink pointer-coarse:h-11";

/**
 * The console around every admin page: the menu on the left, which folds to
 * icons from the hamburger; one header with search, "New", messages and the
 * bell; the most urgent thing waiting on a bar under it. On a phone, a bar at
 * the bottom, and the hamburger opens everything else. Drawers (a case, a
 * chat, a quick action) open on top of whatever page is showing, from the
 * address bar, so a link can point straight at one and the back button closes it.
 */
export async function ConsoleShell({ title, sub, right, children }: { title?: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode }) {
  const url = await consoleUrl();
  const path = url.split("?")[0];
  const query = new URLSearchParams(url.split("?")[1] ?? "");
  const section = sectionOf(path);
  const owner = { kind: "admin" as const, name: "" };
  const [count, actor, nav, notices, queue] = await Promise.all([badges(), currentActor(), navState(), noticesFor(owner), queueCount(owner)]);
  const dots: Partial<Record<string, number>> = { queue, partners: count.partners };
  const open = (drawer: Record<string, string>) => withDrawer(url, drawer);
  const me = (actor || "Owner").trim();
  const meInitials = me
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  const tabs = section.tabs?.some((tab) => tabOn(tab, path))
    ? section.tabs.map((tab) => ({ label: tab.label, href: tab.href, on: tabOn(tab, path), count: tab.href === "/admin/partners/applications" ? count.partners : null }))
    : null;
  const phoneItem = "relative flex flex-1 flex-col items-center gap-[3px] py-1 text-[10.5px] font-bold";

  return (
    <NoticeProvider initial={notices}>
      <div id="console-root" data-nav={nav} className="console min-h-screen bg-[#f6f6fb] text-[14px] text-ink">
        <SearchKey />
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[90] focus:rounded-lg focus:bg-ink focus:px-3 focus:py-2 focus:text-white">
          Skip to the page
        </a>
        <SideNav home="/admin" brand="Shifain" items={SECTIONS.map((item) => ({ id: item.id, label: item.label, icon: item.icon, href: item.href, on: item.id === section.id, count: dots[item.id], hot: true }))} signOut={logoutAction} />

        <div className="min-h-screen md:ml-[var(--nav)]">
          <header className="sticky top-0 z-30 border-b border-line bg-white">
            <div className="flex h-[var(--bar)] items-center gap-1 px-2 md:px-3">
              <NavToggle initial={nav} />
              <Link href={open({ d: "more" })} scroll={false} aria-label="Open the menu" className="c-icon grid md:hidden">
                <CIcon name="menu" size={20} />
              </Link>
              <h1 className="min-w-0 truncate px-1.5 text-[15px] font-extrabold text-ink">{section.label}</h1>
              <div className="flex-1" />
              <form action="/admin/cases" method="get" role="search" className="mr-1 hidden h-[34px] w-[260px] items-center gap-2 rounded-[9px] border border-line bg-surface-muted/60 px-2.5 text-ink-muted focus-within:border-brand focus-within:bg-white lg:flex">
                <CIcon name="search" size={15} />
                <input id="console-search" name="q" placeholder="Patient, case, hospital" aria-label="Search" className="w-full bg-transparent text-[13px] text-ink outline-none" />
                <kbd className="rounded border border-line bg-white px-1.5 text-[11px] text-ink-muted">/</kbd>
              </form>
              <Link href="/admin/cases?view=list" aria-label="Search" title="Search" className="c-icon hidden sm:grid lg:!hidden">
                <CIcon name="search" size={18} />
              </Link>
              <DropMenu label="New" icon="plus" text="New">
                {QUICK.map((item) => (
                  <Link key={item.d} href={open({ d: item.d })} scroll={false} className={menuRow}>
                    <CIcon name={item.icon} size={17} />
                    {item.tip}
                  </Link>
                ))}
              </DropMenu>
              {/* One inbox for every channel; the drawer has a tab for each. */}
              <Link href={open({ d: "inbox", ch: "all" })} aria-label={count.waiting.all ? `Messages: ${count.waiting.all} waiting` : "Messages"} title="Messages" scroll={false} className="c-icon ml-1 hidden md:grid">
                <span className="relative">
                  <CIcon name="msg" size={20} />
                  {count.waiting.all ? <span className="c-dot">{count.waiting.all > 99 ? "99+" : count.waiting.all}</span> : null}
                </span>
              </Link>
              <Bell href="?d=notifs" className="c-icon grid" />
              <span className="hidden md:block">
                <DropMenu label="More tools" icon="grid">
                  <Link href={open({ d: "assistant" })} scroll={false} className={menuRow}>
                    <CIcon name="sparkles" size={17} />
                    AI assistant
                  </Link>
                  <a href="/" target="_blank" rel="noopener noreferrer" className={menuRow}>
                    <CIcon name="external" size={17} />
                    Open the website
                  </a>
                  <Link href={open({ d: "help" })} scroll={false} className={menuRow}>
                    <CIcon name="help" size={17} />
                    Help
                  </Link>
                </DropMenu>
              </span>
              <Link href={open({ d: "account" })} scroll={false} aria-label="Your account" title={me} className="ml-1 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand text-xs font-extrabold text-white pointer-coarse:h-10 pointer-coarse:w-10">
                {meInitials || "S"}
              </Link>
            </div>
            <NoticeBar />
          </header>

          <main id="main" className="mx-auto max-w-[1600px] px-4 pb-28 pt-4 md:px-5 md:pb-12">
            {/* The header already says which section this is: the page does not say it again. */}
            {title && (title !== section.label || sub || right) ? <Greet title={title === section.label ? null : title} sub={sub} right={right} /> : null}
            {tabs ? <Tabs items={tabs} /> : null}
            {children}
          </main>
        </div>

        {/* Phone: bottom bar. Everything else is behind the hamburger. */}
        <nav className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-line bg-white px-1.5 pb-[calc(8px+env(safe-area-inset-bottom))] pt-1.5 md:hidden" aria-label="Main">
          {[
            { id: "home", label: "Home", icon: "home", href: "/admin" },
            { id: "queue", label: "Queue", icon: "list", href: "/admin/queue" },
            { id: "cases", label: "Cases", icon: "case", href: "/admin/cases" },
          ].map((item) => (
            <Link key={item.id} href={item.href} aria-current={section.id === item.id ? "page" : undefined} className={`${phoneItem} ${section.id === item.id ? "text-brand" : "text-ink-muted"}`}>
              <span className="relative">
                <CIcon name={item.icon} size={20} />
                {dots[item.id] ? <span className="c-dot">{dots[item.id]}</span> : null}
              </span>
              {item.label}
            </Link>
          ))}
          <Link href={open({ d: "inbox", ch: "all" })} scroll={false} className={`${phoneItem} text-ink-muted`}>
            <span className="relative">
              <CIcon name="msg" size={20} />
              {count.waiting.all ? <span className="c-dot">{count.waiting.all > 99 ? "99+" : count.waiting.all}</span> : null}
            </span>
            Inbox
          </Link>
          <Bell href="?d=notifs" className={`${phoneItem} text-ink-muted`}>
            Alerts
          </Bell>
        </nav>

        <DrawerHost url={url} query={query} counts={count} />
        <Toast message={query.get("done")} />
      </div>
    </NoticeProvider>
  );
}
