/** Tells the server a page crashed in this browser (see /api/client-error). Never throws. */
export function reportClientError(error: Error & { digest?: string }, boundary: string): void {
  try {
    const body = JSON.stringify({ message: error.message, digest: error.digest ?? null, path: window.location.pathname, boundary });
    if (!navigator.sendBeacon?.("/api/client-error", new Blob([body], { type: "application/json" }))) {
      void fetch("/api/client-error", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => undefined);
    }
  } catch {
    // Reporting is best effort.
  }
}
