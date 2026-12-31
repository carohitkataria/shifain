"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { INTAKE as C, REPORT_TYPES } from "@/lib/intake-flow-copy";
import { holdFiles } from "@/lib/pending-files";
import { t } from "@/lib/localize";
import type { Locale } from "@/lib/i18n";
import { ConsentLine } from "./ConsentLine";
import { Icon } from "./Icon";

/** The homepage's main way in: choose the reports here, and the filled-in form opens on its own page. */
export function UploadCard({ locale }: { locale: Locale }) {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [agreed, setAgreed] = useState(false);
  const [asked, setAsked] = useState(false);
  const [opening, setOpening] = useState(false);

  const start = () => {
    if (agreed) return picker.current?.click();
    setAsked(true);
    document.getElementById("upload-consent")?.focus();
  };

  return (
    <div id="upload-reports" className="scroll-mt-28">
      <input
        ref={picker}
        type="file"
        multiple
        accept={REPORT_TYPES}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="home-report-picker"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (!files.length) return;
          holdFiles(files);
          setOpening(true);
          router.push(`/${locale}/case`);
        }}
      />
      <button
        type="button"
        onClick={start}
        disabled={opening}
        aria-busy={opening}
        className="hero-chat-card group flex w-full items-center gap-4 rounded-full border-2 border-violet-line bg-white p-2.5 pr-3 text-left transition hover:border-violet/50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand sm:gap-5 sm:p-3 sm:pr-4"
      >
        <span className="flex h-14 w-14 flex-none items-center justify-center rounded-full bg-violet-soft text-violet sm:h-[4.5rem] sm:w-[4.5rem]">
          <Icon name="upload" className="h-7 w-7 sm:h-9 sm:w-9" />
        </span>
        <span className="min-w-0 flex-1 border-l border-violet-line/80 pl-4 sm:pl-5">
          <span className="block text-lg font-bold leading-snug text-navy sm:text-[1.4rem]">{t(C.home.title, locale)}</span>
          <span className="mt-0.5 block text-sm leading-snug text-slate sm:text-base" aria-live="polite">
            {t(opening ? C.home.opening : C.home.body, locale)}
          </span>
        </span>
        <span className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-violet text-white transition group-hover:translate-x-0.5 sm:h-14 sm:w-14">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </span>
      </button>
      <ConsentLine
        locale={locale}
        id="upload-consent"
        className="mt-3 px-4 sm:px-6"
        checked={agreed}
        error={asked && !agreed}
        onChange={(event) => {
          setAgreed(event.target.checked);
          // They had already pressed upload: go straight on to choosing the files.
          if (event.target.checked && asked) picker.current?.click();
          setAsked(false);
        }}
      />
    </div>
  );
}
