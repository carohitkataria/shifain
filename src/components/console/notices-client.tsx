"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { consoleHref } from "@/lib/console-url";
import { waited, type Notice } from "@/lib/notice-rules";
import { CIcon } from "./CIcon";

/**
 * What is waiting, kept fresh while the page is open. One reading feeds the
 * bell, the bar and the browser tab's title. It asks again every 45 seconds,
 * only while the tab is showing, and at once when someone comes back to it.
 */
const EVERY = 45_000;
const HIDDEN = "shifain-notices-hidden";

const Context = createContext<{ notices: Notice[]; stale: boolean; fresh: string[] }>({ notices: [], stale: false, fresh: [] });
const useNotices = () => useContext(Context);

export function NoticeProvider({ initial, children }: { initial: Notice[]; children: React.ReactNode }) {
  const [notices, setNotices] = useState(initial);
  const [stale, setStale] = useState(false);
  const [fresh, setFresh] = useState<string[]>([]);
  const known = useRef(new Set(initial.map((notice) => notice.key)));
  const router = useRouter();
  const path = usePathname();

  // A page load or an action brings its own newer reading.
  useEffect(() => {
    setNotices(initial);
    for (const notice of initial) known.current.add(notice.key);
  }, [initial]);

  useEffect(() => {
    let stopped = false;
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch("/api/desk/notices", { cache: "no-store" });
        if (!response.ok) throw new Error(String(response.status));
        const body = (await response.json()) as { notices: Notice[] };
        if (stopped) return;
        const added = body.notices.filter((notice) => !known.current.has(notice.key)).map((notice) => notice.key);
        for (const key of added) known.current.add(key);
        setStale(false);
        setNotices(body.notices);
        if (added.length) {
          setFresh(added);
          // The home pages list the same work: read them again. Other pages may hold a half-written form.
          if (["/admin", "/admin/queue", "/coordinator"].includes(path)) router.refresh();
        }
      } catch {
        if (!stopped) setStale(true);
      }
    };
    const timer = setInterval(ask, EVERY);
    document.addEventListener("visibilitychange", ask);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ask);
    };
  }, [path, router]);

  const urgent = notices.filter((notice) => notice.rank < 2).length;
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\+?\) /, "");
    document.title = urgent ? `(${urgent > 99 ? "99+" : urgent}) ${base}` : base;
  }, [urgent, path]);

  const value = useMemo(() => ({ notices, stale, fresh }), [notices, stale, fresh]);
  const newest = notices.find((notice) => fresh.includes(notice.key));
  return (
    <Context.Provider value={value}>
      {children}
      <p className="sr-only" role="status">
        {newest ? `New: ${newest.title}` : ""}
      </p>
    </Context.Provider>
  );
}

const useCurrent = () => {
  const path = usePathname();
  const query = useSearchParams().toString();
  return query ? `${path}?${query}` : path;
};

/** The bell with its count. For the owner it opens the list over the page; a coordinator's list is on their home. */
export function Bell({ href, className, children }: { href: string; className: string; children?: React.ReactNode }) {
  const { notices, stale } = useNotices();
  const current = useCurrent();
  const count = notices.length;
  const label = stale ? "Notifications: could not check just now" : count ? `Notifications: ${count} waiting` : "Notifications: nothing waiting";
  return (
    <Link href={consoleHref(current, href)} scroll={false} aria-label={label} title={label} className={className}>
      <span className="relative">
        <CIcon name="bell" size={20} />
        {count ? <span className={`c-dot ${stale ? "!bg-[#9a9eae]" : ""}`}>{count > 99 ? "99+" : count}</span> : null}
      </span>
      {children}
    </Link>
  );
}

const BAR: Record<Notice["tone"], string> = {
  red: "bg-red-50 text-red-700",
  rose: "bg-rose-50 text-rose-700",
  brand: "bg-brand-tint text-brand-deep",
  amber: "bg-saffron-tint text-[#8a4a06]",
  sky: "bg-sky-50 text-sky-800",
  teal: "bg-teal-50 text-teal-800",
};

const readHidden = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(HIDDEN) ?? "[]");
  } catch {
    return [];
  }
};

/**
 * One line under the header with the most urgent thing waiting, on every page
 * but the home pages, which list all of it. Step through with the arrows; the
 * cross hides that one in this browser, and the bell still counts it.
 */
export function NoticeBar() {
  const { notices, fresh } = useNotices();
  const current = useCurrent();
  const [hidden, setHidden] = useState<string[] | null>(null);
  const [at, setAt] = useState(0);
  useEffect(() => setHidden(readHidden()), []);
  useEffect(() => {
    if (fresh.length) setAt(0);
  }, [fresh]);

  const hide = useCallback(
    (key: string) => {
      const next = [...(hidden ?? []), key].slice(-200);
      setHidden(next);
      setAt(0);
      try {
        localStorage.setItem(HIDDEN, JSON.stringify(next));
      } catch {
        // Private browsing: hidden until the page is loaded again.
      }
    },
    [hidden],
  );

  const path = current.split("?")[0];
  if (!hidden || ["/admin", "/admin/queue", "/coordinator"].includes(path)) return null;
  const shown = notices.filter((notice) => notice.rank < 2 && !hidden.includes(notice.key));
  // Something that arrived while this page was open comes first.
  shown.sort((a, b) => Number(fresh.includes(b.key)) - Number(fresh.includes(a.key)));
  if (!shown.length) return null;
  const index = at % shown.length;
  const notice = shown[index];
  const since = waited(notice.at);
  const small = "grid h-7 w-7 shrink-0 place-items-center rounded-md hover:bg-black/5 pointer-coarse:h-11 pointer-coarse:w-9";
  return (
    <div role="region" aria-label="Waiting now" className={`flex items-center gap-2 border-b border-line px-4 py-1 text-[13px] md:px-5 ${BAR[notice.tone]}`}>
      <CIcon name={notice.icon} size={16} />
      <Link href={consoleHref(current, notice.href)} scroll={false} className="flex min-w-0 flex-1 items-baseline gap-2 py-1 hover:underline">
        <b className="truncate font-bold">{notice.title}</b>
        <span className="hidden min-w-0 truncate opacity-80 sm:block">{notice.sub}</span>
      </Link>
      {since ? (
        <span className="hidden shrink-0 items-center gap-1 text-xs font-semibold tabular-nums sm:inline-flex" title="Waiting for">
          <CIcon name="clock" size={13} />
          {since}
        </span>
      ) : null}
      {shown.length > 1 ? (
        <span className="flex shrink-0 items-center text-xs font-semibold tabular-nums">
          <button type="button" aria-label="Previous" className={small} onClick={() => setAt(index + shown.length - 1)}>
            <CIcon name="chev-l" size={14} />
          </button>
          {index + 1}/{shown.length}
          <button type="button" aria-label="Next" className={small} onClick={() => setAt(index + 1)}>
            <CIcon name="chev-r" size={14} />
          </button>
        </span>
      ) : null}
      <button type="button" aria-label="Hide this one" title="Hide this one" className={small} onClick={() => hide(notice.key)}>
        <CIcon name="x" size={14} />
      </button>
    </div>
  );
}
