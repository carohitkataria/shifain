"use client";

import Link from "next/link";
import { useEffect } from "react";
import { reportClientError } from "@/lib/report-client-error";

/** A console page that crashed: say so plainly, report it, and offer a retry. */
export default function ConsoleError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[shifain] console error", error.digest ?? error.message);
    reportClientError(error, "console");
  }, [error]);
  return (
    <main className="mx-auto max-w-xl px-6 py-20 text-center">
      <h1 className="text-2xl font-extrabold text-ink">This page hit an error</h1>
      <p className="mt-3 text-ink-soft">It has been logged under Settings → Errors{error.digest ? ` (reference ${error.digest})` : ""}. Try again, or go back to the console home.</p>
      <div className="mt-6 flex justify-center gap-3">
        <button type="button" onClick={reset} className="h-11 rounded-xl bg-brand px-5 font-bold text-white hover:bg-brand-deep">Try again</button>
        <Link href="/admin" className="inline-flex h-11 items-center rounded-xl border border-line px-5 font-bold text-ink">Console home</Link>
      </div>
    </main>
  );
}
