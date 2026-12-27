import { LOCALE_META, type Locale } from "@/lib/i18n";
import type { L } from "@/lib/content-types";
import { t } from "@/lib/localize";
import { GUIDE_COPY, type Guide, type GuideReview } from "@/lib/treatment-guides";

const H2 = "text-lg font-extrabold tracking-tight text-ink sm:text-xl";

function List({ title, items, locale, ordered = false }: { title: L; items: L[]; locale: Locale; ordered?: boolean }) {
  const Tag = ordered ? "ol" : "ul";
  return (
    <section>
      <h2 className={H2}>{t(title, locale)}</h2>
      <Tag className={`mt-3 space-y-2.5 pl-5 leading-relaxed text-ink-soft marker:text-brand ${ordered ? "list-decimal" : "list-disc"}`}>
        {items.map((item) => (
          <li key={item.en}>{t(item, locale)}</li>
        ))}
      </Tag>
    </section>
  );
}

function Text({ title, body, locale }: { title: L; body: L; locale: Locale }) {
  return (
    <section>
      <h2 className={H2}>{t(title, locale)}</h2>
      <p className="mt-3 leading-relaxed text-ink-soft">{t(body, locale)}</p>
    </section>
  );
}

/** The long read on a condition, with its reviewer and sources. The console shows it without a reviewer. */
export function TreatmentGuide({ guide, review, locale }: { guide: Guide; review: GuideReview | null; locale: Locale }) {
  return (
    <div className="space-y-9">
      <div>
        <p className="text-lg leading-relaxed text-ink">{t(guide.lead, locale)}</p>
        {review ? (
          <p className="mt-3 text-sm text-ink-soft">
            {t(GUIDE_COPY.reviewed, locale)} <b className="text-ink">{review.name}</b>, {t(review.credentials, locale)} ·{" "}
            <time dateTime={review.date}>
              {new Intl.DateTimeFormat(LOCALE_META[locale].htmlLang, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${review.date}T00:00:00Z`))}
            </time>
          </p>
        ) : null}
      </div>
      <List title={GUIDE_COPY.who} items={guide.who} locale={locale} />
      <List title={GUIDE_COPY.steps} items={guide.steps} locale={locale} ordered />
      <List title={GUIDE_COPY.recovery} items={guide.recovery} locale={locale} />
      <List title={GUIDE_COPY.risks} items={guide.risks} locale={locale} />
      <Text title={GUIDE_COPY.flying} body={guide.flying} locale={locale} />
      <Text title={GUIDE_COPY.price} body={GUIDE_COPY.priceBody} locale={locale} />
      <Text title={GUIDE_COPY.send} body={guide.send} locale={locale} />
      <section>
        <h2 className={H2}>{t(GUIDE_COPY.faqs, locale)}</h2>
        <div className="mt-3 space-y-5">
          {guide.faqs.map((faq) => (
            <div key={faq.q.en}>
              <h3 className="font-bold text-ink">{t(faq.q, locale)}</h3>
              <p className="mt-1 leading-relaxed text-ink-soft">{t(faq.a, locale)}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="border-t border-line pt-5 text-sm text-ink-soft">
        <p>{t(GUIDE_COPY.notAdvice, locale)}</p>
        <h2 className="mt-4 font-bold text-ink">{t(GUIDE_COPY.sources, locale)}</h2>
        <ul className="mt-2 space-y-1.5" translate="no">
          {guide.sources.map((source) => (
            <li key={source.url}>
              <a href={source.url} target="_blank" rel="noopener noreferrer" className="break-words text-brand hover:underline">
                {source.title}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
