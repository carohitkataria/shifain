import Link from "next/link";
import { cookies } from "next/headers";
import { NAV_COOKIE } from "@/lib/console-url";
import { CIcon } from "./CIcon";

export type NavItem = { id: string; label: string; icon: string; href: string; on: boolean; count?: number; /** Someone is waiting: shown in red. */ hot?: boolean };

/** Whether this browser last left the menu open or folded; empty until someone chooses. */
export async function navState(): Promise<"full" | "mini" | ""> {
  const value = (await cookies()).get(NAV_COOKIE)?.value;
  return value === "full" || value === "mini" ? value : "";
}

const item = "group relative flex h-10 w-full shrink-0 items-center gap-3 rounded-[10px] px-[11px] text-[13.5px] font-semibold";
/* Folded, the name moves beside the icon and shows on hover and on keyboard focus. */
const name =
  "mini:pointer-events-none mini:absolute mini:left-[calc(100%+10px)] mini:z-50 mini:whitespace-nowrap mini:rounded-lg mini:bg-ink mini:px-2.5 mini:py-1.5 mini:text-xs mini:text-white mini:opacity-0 mini:transition-opacity mini:group-hover:opacity-100 mini:group-focus-visible:opacity-100";

/** The team's menu, for the owner and for a coordinator: icons with names, or icons alone. A phone gets a bar at the bottom instead. */
export function SideNav({ home, brand, items, signOut }: { home: string; brand: string; items: NavItem[]; signOut: () => Promise<void> }) {
  return (
    <aside id="console-nav" aria-label="Main sections" className="fixed inset-y-0 left-0 z-40 hidden w-[var(--nav)] flex-col border-r border-line bg-white px-2.5 pb-2.5 md:flex">
      <Link href={home} aria-label={`${brand} home`} className="flex h-[var(--bar)] shrink-0 items-center gap-2.5 px-0.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-brand text-white">
          <CIcon name="cross" size={20} />
        </span>
        <span className="truncate text-[15px] font-extrabold tracking-tight text-ink mini:hidden">{brand}</span>
      </Link>
      <nav className="flex min-h-0 flex-1 flex-col gap-0.5 pt-1 [@media(max-height:560px)]:overflow-y-auto">
        {items.map((entry) => (
          <Link key={entry.id} href={entry.href} title={entry.label} aria-current={entry.on ? "page" : undefined} className={`${item} ${entry.on ? "bg-brand-tint text-brand" : "text-ink-soft hover:bg-surface-muted hover:text-ink"}`}>
            <CIcon name={entry.icon} size={18} />
            <span className={name}>{entry.label}</span>
            {entry.count ? (
              <span className={`ml-auto rounded-full px-1.5 text-[11px] font-extrabold tabular-nums mini:absolute mini:right-0 mini:top-0.5 mini:border-[1.5px] mini:border-white mini:px-1 mini:text-[10px] ${entry.hot ? "bg-rose-600 text-white" : "bg-surface-muted text-ink-soft"}`}>{entry.count > 99 ? "99+" : entry.count}</span>
            ) : null}
          </Link>
        ))}
      </nav>
      <form action={signOut} className="shrink-0">
        <button type="submit" title="Sign out" className={`${item} text-ink-muted hover:bg-red-50 hover:text-red-600`}>
          <CIcon name="logout" size={18} />
          <span className={name}>Sign out</span>
        </button>
      </form>
    </aside>
  );
}
