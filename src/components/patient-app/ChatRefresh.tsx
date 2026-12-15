"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Keeps an open chat up to date: re-reads it every few seconds while the tab is visible. */
export function ChatRefresh({ everyMs = 8000 }: { everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, everyMs);
    return () => window.clearInterval(timer);
  }, [router, everyMs]);
  return null;
}
