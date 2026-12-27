"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * A thin violet bar across the top while the next page is on its way, so a
 * tap never looks ignored on a slow connection. It starts when an in-site
 * link is clicked and finishes when the address changes; it never shows for
 * a quick page (under 150 ms) and gives up after 15 seconds.
 */
function Bar() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const timers = useRef<number[]>([]);

  const clear = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };

  // The address changed: the new page is here.
  useEffect(() => {
    clear();
    timers.current.push(window.setTimeout(() => setState((now) => (now === "idle" ? now : "done")), 0));
    timers.current.push(window.setTimeout(() => setState("idle"), 300));
    return clear;
  }, [pathname, search]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const to = new URL(anchor.href, window.location.href);
      if (to.origin !== window.location.origin || to.pathname.startsWith("/api/")) return;
      if (to.pathname === window.location.pathname && to.search === window.location.search) return;
      clear();
      timers.current.push(window.setTimeout(() => setState("busy"), 150));
      timers.current.push(window.setTimeout(() => setState("idle"), 15_000));
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  if (state === "idle") return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px]">
      <div className={`h-full bg-[color:var(--color-brand)] shadow-[0_0_8px_var(--color-brand)] ${state === "busy" ? "nav-progress-busy" : "nav-progress-done"}`} />
    </div>
  );
}

export function NavProgress() {
  // useSearchParams needs a Suspense boundary so static pages still prerender.
  return (
    <Suspense fallback={null}>
      <Bar />
    </Suspense>
  );
}
