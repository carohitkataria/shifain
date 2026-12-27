"use client";

import { useEffect, useState } from "react";

/**
 * A hospital's Google rating (under its name) and top Google reviews (as a
 * section), read live from /api/hospitals/:id/google in the visitor's browser.
 * Both parts share one request per page view; crawlers that run no script
 * never cause one. Nothing shows until Google answers, and nothing at all if
 * it does not. Reviews are shown as Google returns them, with their authors,
 * and link back to Google, as its terms require.
 */

type Review = { author: string; authorUrl: string | null; rating: number | null; text: string; when: string | null; url: string | null };
type Summary = { rating: number; count: number; url: string | null; reviews: Review[] };

const requests = new Map<string, Promise<Summary | null>>();

function load(hospitalId: string, lang: string): Promise<Summary | null> {
  const key = `${hospitalId}|${lang}`;
  let request = requests.get(key);
  if (!request) {
    request = fetch(`/api/hospitals/${encodeURIComponent(hospitalId)}/google?lang=${encodeURIComponent(lang)}`, { cache: "no-store" })
      .then((response) => (response.status === 200 ? (response.json() as Promise<Summary>) : null))
      .catch(() => null);
    requests.set(key, request);
  }
  return request;
}

function useSummary(hospitalId: string, lang: string): Summary | null {
  const [summary, setSummary] = useState<Summary | null>(null);
  useEffect(() => {
    let live = true;
    void load(hospitalId, lang).then((value) => {
      if (live) setSummary(value);
    });
    return () => {
      live = false;
    };
  }, [hospitalId, lang]);
  return summary;
}

function Stars({ value }: { value: number }) {
  const full = Math.round(value);
  return (
    <span aria-hidden="true" className="tracking-tight text-amber-500">
      {"★★★★★".slice(0, full)}
      <span className="text-line">{"★★★★★".slice(full)}</span>
    </span>
  );
}

const count = (value: number, lang: string) => value.toLocaleString(lang === "en" ? "en-IN" : "ru-RU");

/** "4.6 ★★★★★ 2,345 Google reviews", linked to the Google listing. */
export function GoogleRatingBadge({ hospitalId, lang, fallbackUrl, reviewsLabel, ariaLabel }: {
  hospitalId: string;
  lang: string;
  fallbackUrl: string;
  /** "{count} Google reviews", with {count} in it. */
  reviewsLabel: string;
  /** "Rated {rating} out of 5 from {count} reviews on Google". */
  ariaLabel: string;
}) {
  const summary = useSummary(hospitalId, lang);
  if (!summary) return null;
  const shown = count(summary.count, lang);
  return (
    <a
      href={summary.url ?? fallbackUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-2 inline-flex flex-wrap items-center gap-x-1.5 text-sm text-ink-soft hover:text-ink"
      aria-label={ariaLabel.replace("{rating}", summary.rating.toFixed(1)).replace("{count}", shown)}
    >
      <span className="font-extrabold text-ink">{summary.rating.toFixed(1)}</span>
      <Stars value={summary.rating} />
      <span className="font-semibold">{reviewsLabel.replace("{count}", shown)}</span>
    </a>
  );
}

/** Up to three of the reviews Google ranks most relevant, as their own section. */
export function GoogleReviewsSection({ hospitalId, lang, fallbackUrl, title, seeAll, fromGoogle }: {
  hospitalId: string;
  lang: string;
  fallbackUrl: string;
  title: string;
  seeAll: string;
  fromGoogle: string;
}) {
  const summary = useSummary(hospitalId, lang);
  const reviews = summary?.reviews.slice(0, 3) ?? [];
  if (!summary || reviews.length === 0) return null;
  return (
    <section id="google-reviews" className="card scroll-mt-24 p-5 sm:p-8" aria-labelledby="google-reviews-title">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
        <h2 id="google-reviews-title" className="text-[clamp(1.25rem,1.1rem+0.6vw,1.6rem)] font-extrabold leading-tight tracking-tight text-ink">
          {title}
        </h2>
        <a href={summary.url ?? fallbackUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-bold text-brand hover:underline">
          {seeAll}
        </a>
      </div>
      <ul className="mt-5 grid gap-4 md:grid-cols-3">
        {reviews.map((review, index) => (
          <li key={`${review.author}-${index}`} className="flex min-w-0 flex-col rounded-2xl p-4 ring-1 ring-line">
            <div className="flex items-center justify-between gap-2 text-sm">
              {review.rating ? <Stars value={review.rating} /> : <span />}
              {review.when ? <span className="text-ink-muted">{review.when}</span> : null}
            </div>
            <p className="mt-2 line-clamp-6 text-sm leading-relaxed text-ink-soft">{review.text}</p>
            <p className="mt-auto pt-3 text-sm font-bold text-ink">
              {review.authorUrl ? (
                <a href={review.authorUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
                  {review.author}
                </a>
              ) : (
                review.author
              )}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-ink-muted">{fromGoogle}</p>
    </section>
  );
}
