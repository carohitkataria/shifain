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
    text: "Cookies help us improve the site. Your health pages are never recorded.",
    privacy: "Details",
    accept: "Accept",
    decline: "Decline",
  },
  ru: {
    text: "Cookie помогают улучшать сайт. Страницы о здоровье не записываются.",
    privacy: "Подробнее",
    accept: "Принять",
    decline: "Отклонить",
  },
  uz: {
    text: "Cookie saytni yaxshilashga yordam beradi. Sog'liq sahifalari yozib olinmaydi.",
    privacy: "Batafsil",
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
      className="fixed inset-x-0 bottom-0 z-[2147483000] flex items-center justify-center gap-x-3 border-t border-line bg-white px-4 py-1.5 text-[12px] sm:gap-x-4 sm:text-[13px] leading-snug text-ink"
    >
      <p className="m-0 min-w-0 flex-1 sm:flex-none">
        {copy.text}{" "}
        <a href={`/${locale}/privacy`} className="font-semibold text-brand underline">
          {copy.privacy}
        </a>
      </p>
      <div className="flex shrink-0 gap-1">
        <button
          type="button"
          onClick={() => choose("denied")}
          className="min-h-11 rounded-full px-2 sm:px-3 font-semibold text-ink underline-offset-2 hover:underline"
        >
          {copy.decline}
        </button>
        <button type="button" onClick={() => choose("granted")} className="min-h-11 rounded-full px-2 sm:px-3 font-bold text-brand underline-offset-2 hover:underline">
          {copy.accept}
        </button>
      </div>
    </div>
  );
}
