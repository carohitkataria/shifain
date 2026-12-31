"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Building2, CalendarDays, Inbox, LayoutDashboard, ListChecks, LogOut, Menu, Settings2, Stamp, X } from "lucide-react";
import { LogoMark } from "@/components/Logo";

const ICONS = { overview: LayoutDashboard, tasks: ListChecks, cases: Inbox, visa: Stamp, schedule: CalendarDays, hospitals: Building2, profile: Settings2 } as const;
export type NavKey = keyof typeof ICONS;
export type NavItem = { key: NavKey; href: string; label: string; count?: number };

/**
 * The hospital portal's frame: a sidebar on wide screens, a menu button and a
 * drawer on phones. The drawer closes on Escape, on a link, and when the page
 * changes, and gives focus back to the button that opened it.
 */
export function PortalShell({
  title,
  userName,
  nav,
  signOut,
  children,
}: {
  title: string;
  userName: string;
  nav: NavItem[];
  signOut: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  // Open only on the page it was opened on: moving to another page closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (value: boolean) => setOpenOn(value ? pathname : null);
  const button = useRef<HTMLButtonElement>(null);
  const firstLink = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!open) return;
    firstLink.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenOn(null);
        button.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  // The overview is active only on itself; every other item also on its sub-pages.
  const active = (item: NavItem) => (item.key === "overview" ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`));

  const links = (onPick?: () => void) => (
    <ul className="space-y-1">
      {nav.map((item, index) => {
        const Icon = ICONS[item.key];
        const current = active(item);
        return (
          <li key={item.key}>
            <Link
              ref={onPick && index === 0 ? firstLink : undefined}
              href={item.href}
              onClick={onPick}
              aria-current={current ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${current ? "bg-brand text-white" : "text-ink-soft hover:bg-brand-tint hover:text-brand-deep"}`}
            >
              <Icon aria-hidden="true" className="h-5 w-5 flex-none" />
              <span className="flex-1">{item.label}</span>
              {item.count ? (
                <span className={`min-w-6 rounded-full px-2 py-0.5 text-center text-xs font-bold ${current ? "bg-white/20 text-white" : "bg-saffron-tint text-saffron"}`}>
                  {item.count}
                  <span className="sr-only"> to do</span>
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="min-h-screen bg-surface-muted" lang="en">
      <a href="#portal-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:font-semibold focus:text-brand">
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4">
          <button
            ref={button}
            type="button"
            onClick={() => setOpen(true)}
            aria-expanded={open}
            aria-controls="portal-drawer"
            aria-label="Open menu"
            className="-ml-1 inline-flex h-11 w-11 items-center justify-center rounded-xl text-ink hover:bg-brand-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand lg:hidden"
          >
            <Menu aria-hidden="true" className="h-6 w-6" />
          </button>
          <LogoMark className="h-9 w-auto flex-none" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-extrabold leading-tight text-ink sm:text-base">{title}</p>
            <p className="truncate text-xs text-ink-muted">Hospital partner portal</p>
          </div>
          <p className="hidden text-sm text-ink-soft md:block">{userName}</p>
          <div className="hidden lg:block">{signOut}</div>
        </div>
      </header>

      {/* Drawer, phones and tablets */}
      <div className={`fixed inset-0 z-40 lg:hidden ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
        <div className={`absolute inset-0 bg-ink/40 transition-opacity duration-200 motion-reduce:transition-none ${open ? "opacity-100" : "opacity-0"}`} onClick={() => setOpen(false)} />
        <nav
          id="portal-drawer"
          aria-label="Portal"
          className={`absolute inset-y-0 left-0 flex w-[min(20rem,85vw)] flex-col bg-white shadow-xl transition-transform duration-200 ease-out motion-reduce:transition-none ${open ? "translate-x-0" : "-translate-x-full"}`}
          inert={!open}
        >
          <div className="flex h-16 items-center justify-between border-b border-line px-4">
            <LogoMark className="h-9 w-auto" />
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                button.current?.focus();
              }}
              aria-label="Close menu"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-ink hover:bg-brand-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <X aria-hidden="true" className="h-6 w-6" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3">{links(() => setOpen(false))}</div>
          <div className="border-t border-line p-4">
            <p className="mb-3 truncate text-sm text-ink-soft">{userName}</p>
            {signOut}
          </div>
        </nav>
      </div>

      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:py-8">
        <nav aria-label="Portal" className="hidden lg:block">
          <div className="sticky top-24">{links()}</div>
        </nav>
        <main id="portal-main" className="min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}

export function SignOutButton() {
  return (
    <button type="submit" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-white px-3 text-sm font-semibold text-ink-soft hover:border-brand hover:text-brand-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
      <LogOut aria-hidden="true" className="h-4 w-4" />
      Sign out
    </button>
  );
}
