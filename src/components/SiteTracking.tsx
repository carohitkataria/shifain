"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { Locale } from "@/lib/i18n";
import { trackingPathOf, isRecordedPath } from "@/lib/tracking-rules";

/**
 * Google Analytics 4 (traffic, sources, conversions) and Microsoft Clarity
 * (heatmaps and session recordings) for shifain.com.
 *
 * Nothing loads until the visitor accepts the notice: India's DPDP Act asks
 * for consent first. The choice is remembered on this device only.
 *
 * - GA counts page views by path only: no query string, and case numbers
 *   replaced, because "/plan/UZ12345" identifies a patient.
 * - Clarity is health-data aware: it is never even loaded on the patient
 *   account, plan or coordinator pages, and it stops when the visitor moves
 *   onto one of them, because those show diagnoses and reports.
 *
 * The site's own cookie-less visitor counter and Cloudflare Web Analytics are
 * separate and unaffected (VisitTracker, CloudflareAnalytics).
 */

const GA_ID = process.env.NEXT_PUBLIC_GA_ID || "G-BZ6SHGZTZ8";
const CLARITY_ID = process.env.NEXT_PUBLIC_CLARITY_ID || "zqzub62ebu";
const CONSENT_KEY = "shifain_analytics_consent";

type Consent = "granted" | "denied" | null;
type Gtag = (...args: unknown[]) => void;
type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[] };
type TrackingWindow = Window & { dataLayer?: unknown[]; gtag?: Gtag; clarity?: ClarityFn };

const win = () => window as TrackingWindow;

function readConsent(): Consent {
  try {
    const value = window.localStorage.getItem(CONSENT_KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return null;
  }
}

function saveConsent(value: Exclude<Consent, null>) {
  try {
    window.localStorage.setItem(CONSENT_KEY, value);
  } catch {
    // Private mode: the notice simply shows again next visit.
  }
}

let gaLoaded = false;
let clarityLoaded = false;

function addScript(src: string) {
  const script = document.createElement("script");
  script.async = true;
  script.src = src;
  document.head.appendChild(script);
}

function loadGa() {
  if (gaLoaded || !GA_ID) return;
  gaLoaded = true;
  const w = win();
  w.dataLayer = w.dataLayer || [];
  // gtag must push the arguments object itself, as Google's snippet does.
  // eslint-disable-next-line prefer-rest-params
  w.gtag = function gtag() { w.dataLayer!.push(arguments); };
  w.gtag("js", new Date());
  // Page views are sent by hand on each navigation, with a cleaned path.
  w.gtag("config", GA_ID, { send_page_view: false, anonymize_ip: true });
  addScript(`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`);
}

function loadClarity() {
  if (clarityLoaded || !CLARITY_ID) return;
  clarityLoaded = true;
  const w = win();
  const queue: ClarityFn = function clarity(...args: unknown[]) {
    (queue.q = queue.q || []).push(args);
  };
  w.clarity = w.clarity || queue;
  addScript(`https://www.clarity.ms/tag/${CLARITY_ID}`);
  w.clarity("consent");
}

/** A conversion or other event, e.g. trackEvent("generate_lead"). Does nothing without consent. */
export function trackEvent(name: string, params: Record<string, unknown> = {}) {
  if (!gaLoaded) return;
  win().gtag?.("event", name, { transport_type: "beacon", ...params });
}

const NOTICE = {
  en: {
    text: "We use cookies (Google Analytics and Microsoft Clarity) to see how visitors use Shifain, so we can improve it. Your plan and account pages are never recorded. No ads, and we never sell your data.",
    privacy: "Privacy policy",
    accept: "Accept",
    decline: "Decline",
  },
  ru: {
    text: "Мы используем файлы cookie (Google Analytics и Microsoft Clarity), чтобы понимать, как посетители пользуются Shifain, и улучшать сайт. Страницы вашего плана и личного кабинета не записываются. Без рекламы, и мы никогда не продаём ваши данные.",
    privacy: "Политика конфиденциальности",
    accept: "Принять",
    decline: "Отклонить",
  },
  uz: {
    text: "Tashrifchilar Shifain'dan qanday foydalanishini bilish va saytni yaxshilash uchun cookie fayllaridan (Google Analytics va Microsoft Clarity) foydalanamiz. Rejangiz va shaxsiy kabinetingiz sahifalari yozib olinmaydi. Reklama yo'q va ma'lumotlaringizni hech qachon sotmaymiz.",
    privacy: "Maxfiylik siyosati",
    accept: "Qabul qilish",
    decline: "Rad etish",
  },
} as const;

export function SiteTracking({ locale }: { locale: Locale }) {
  const pathname = usePathname() ?? "/";
  // Read after mount: the server cannot know the choice, and the notice must not flash for those who chose.
  const [consent, setConsent] = useState<Consent | "unknown">("unknown");

  useEffect(() => {
    setConsent(readConsent());
  }, []);

  useEffect(() => {
    if (consent !== "granted") return;
    const w = win();
    loadGa();
    const recorded = isRecordedPath(pathname);
    if (recorded) loadClarity();
    if (clarityLoaded) w.clarity?.(recorded ? "start" : "stop");
    w.gtag?.("event", "page_view", {
      page_path: trackingPathOf(pathname),
      page_location: `${window.location.origin}${trackingPathOf(pathname)}`,
      page_title: document.title,
    });
  }, [consent, pathname]);

  if (consent !== null) return null;

  const copy = NOTICE[locale as keyof typeof NOTICE] ?? NOTICE.en;
  const choose = (value: Exclude<Consent, null>) => {
    saveConsent(value);
    setConsent(value);
  };

  return (
    <div
      role="region"
      aria-label="Cookie notice"
      className="fixed inset-x-4 bottom-4 z-[2147483000] mx-auto max-w-xl rounded-2xl border border-line bg-white p-4 text-sm leading-relaxed text-ink shadow-xl sm:bottom-6"
    >
      <p className="m-0">
        {copy.text}{" "}
        <a href={`/${locale}/privacy`} className="font-semibold text-brand underline">
          {copy.privacy}
        </a>
      </p>
      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => choose("denied")}
          className="min-h-11 rounded-full border border-line px-5 font-semibold text-ink hover:border-brand"
        >
          {copy.decline}
        </button>
        <button type="button" onClick={() => choose("granted")} className="min-h-11 rounded-full bg-brand px-5 font-semibold text-white hover:bg-brand-deep">
          {copy.accept}
        </button>
      </div>
    </div>
  );
}
