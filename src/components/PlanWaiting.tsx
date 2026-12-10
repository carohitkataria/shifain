"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Past this the server has settled the case as a coordinator's (PLANNING_TIMEOUT_MS is 5 minutes). */
const GIVE_UP_AFTER_MS = 5 * 60_000 + 20_000;

/**
 * The plan is written after the upload request has already returned, so this
 * waits for it. Polling beats a websocket here: one small request every few
 * seconds, and it recovers by itself if the patient's connection drops.
 *
 * It stops as soon as the case leaves "planning", and in any case after a few
 * minutes: then one last refresh shows the page the server now has, which is
 * the coordinator's page if the planner never finished.
 */
export function PlanWaiting({ reference }: { reference: string }) {
  const router = useRouter();

  useEffect(() => {
    let stopped = false;
    const startedAt = Date.now();

    const stop = () => {
      stopped = true;
      clearInterval(timer);
    };

    const tick = async () => {
      if (stopped) return;
      if (Date.now() - startedAt > GIVE_UP_AFTER_MS) {
        stop();
        router.refresh();
        return;
      }
      try {
        const response = await fetch(`/api/case/${reference}/status`, { cache: "no-store" });
        if (!response.ok) return;
        const { status } = (await response.json()) as { status: string };
        if (!stopped && status !== "planning") {
          stop();
          router.refresh();
        }
      } catch {
        // Offline or a blip — the next tick tries again.
      }
    };

    const timer = setInterval(tick, 3000);
    return stop;
  }, [reference, router]);

  return (
    <span className="inline-flex h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-brand" aria-hidden="true" />
  );
}
