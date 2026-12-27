/**
 * What a page looks like while its data is on its way (loading.tsx): the
 * header, a title and a few grey blocks in the page's own layout, so the
 * screen answers at once and nothing jumps when the real page arrives.
 */
const block = "animate-pulse rounded-2xl bg-ink/[0.06]";

export function PageSkeleton({ kind = "detail" }: { kind?: "detail" | "list" }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="min-h-screen bg-surface">
      <span className="sr-only">Loading…</span>
      <div className="h-16 border-b border-line bg-white" />
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className={`${block} h-4 w-40`} />
        <div className={`${block} mt-4 h-9 w-3/4 max-w-xl`} />
        <div className={`${block} mt-3 h-4 w-1/2 max-w-md`} />
        {kind === "detail" ? (
          <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_340px]">
            <div className="space-y-4">
              <div className={`${block} aspect-[16/7] w-full`} />
              <div className={`${block} h-24`} />
              <div className={`${block} h-40`} />
            </div>
            <div className={`${block} h-72`} />
          </div>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className={`${block} h-56`} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
