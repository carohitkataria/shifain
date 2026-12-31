import { INTAKE as C } from "@/lib/intake-flow-copy";
import { t } from "@/lib/localize";
import type { Locale } from "@/lib/i18n";

/** The one-line agreement; what exactly is agreed to is one tap away, in the terms. */
export function ConsentLine({ locale, id, error, className = "", ...box }: { locale: Locale; id: string; error?: boolean } & Omit<React.ComponentProps<"input">, "type" | "id">) {
  return (
    <div className={className}>
      <div className="flex items-start gap-2.5 text-sm leading-snug text-ink-soft">
        <input {...box} id={id} type="checkbox" aria-invalid={error || undefined} aria-describedby={error ? `${id}-error` : undefined} className="h-5 w-5 shrink-0 accent-[var(--color-brand)]" />
        <span className="pt-px">
          <label htmlFor={id} className="cursor-pointer">
            {t(C.consent, locale)}
          </label>{" "}
          <a href={`/${locale}/terms#reports`} target="_blank" rel="noopener" className="font-semibold text-brand underline underline-offset-2">
            {t(C.fullTerms, locale)}
          </a>
        </span>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-sm font-medium text-red-600">
          {t(C.consentNeeded, locale)}
        </p>
      ) : null}
    </div>
  );
}
