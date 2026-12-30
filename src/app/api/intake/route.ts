import { NextResponse, type NextRequest } from "next/server";
import { clientAddress } from "@/lib/origin";
import { allowHit } from "@/lib/rate-limit";
import { declaredTooLarge } from "@/lib/upload-guard";
import { isDatabaseConfigured } from "@/lib/db";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n";
import { countryOf } from "@/lib/visitor-rules";
import { COUNTRY_BY_CODE } from "@/lib/countries";
import { listedDoctor, listedHospital } from "@/lib/directory";
import { OPENED_COOKIE, openedCookie } from "@/lib/case-access";
import {
  addWords,
  confirmDraft,
  currentDraft,
  draftView,
  forgetDraft,
  missingFor,
  removeFile,
  saveCorrections,
  sendCode,
  sendResumeLink,
  startDraft,
  type Corrections,
} from "@/lib/intake-flow";

/**
 * The unfinished case in this browser: read it (GET), or take the next step
 * (POST {action}). Files go to ./file. Every answer is about the draft in the
 * signed cookie only; no reference is accepted from the request.
 */
const HOUR = 60 * 60_000;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET() {
  if (!isDatabaseConfigured()) return json({ draft: null });
  const record = await currentDraft();
  return json({ draft: record ? await draftView(record) : null });
}

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) return json({ error: "off" }, 503);
  if (declaredTooLarge(request.headers, 200_000)) return json({ error: "size" }, 413);
  const body = (await request.json().catch(() => null)) as (Corrections & Record<string, unknown>) | null;
  if (!body) return json({ error: "body" }, 400);
  const locale = isLocale(String(body.locale)) ? (String(body.locale) as typeof DEFAULT_LOCALE) : DEFAULT_LOCALE;
  const ip = clientAddress(request);

  if (body.action === "start") {
    // Health details are taken only with the patient's explicit agreement.
    if (body.consent !== true) return json({ error: "consent" }, 400);
    // A field people never see; only a script fills it in.
    if (body.website) return json({ error: "body" }, 400);
    if (!allowHit(`intake-start:${ip}`, 8, HOUR) || !allowHit("intake-start:site", 200, HOUR)) return json({ error: "slow" }, 429);
    const code = countryOf(request.headers.get("cf-ipcountry"), String(body.timeZone ?? "").slice(0, 60));
    const [hospital, doctor] = await Promise.all([
      body.hospitalId ? listedHospital(String(body.hospitalId).slice(0, 120)) : null,
      body.doctorId ? listedDoctor(String(body.doctorId).slice(0, 120)) : null,
    ]);
    const requested = hospital || doctor ? { hospitalId: hospital?._id ?? null, hospitalName: hospital ? [hospital.name, hospital.city].filter(Boolean).join(", ") : null, doctorId: doctor?._id ?? null, doctorName: doctor?.name ?? null } : null;
    const record = await startDraft({ locale, country: COUNTRY_BY_CODE.get(code)?.name ?? "", requested });
    return json({ draft: await draftView(record) });
  }

  const record = await currentDraft();
  if (!record) return json({ error: "gone" }, 410);

  switch (body.action) {
    case "forget":
      // The draft stays for the team; this browser starts afresh.
      await forgetDraft();
      return json({ draft: null });
    case "words": {
      if (!allowHit(`intake-words:${ip}`, 20, HOUR) || !allowHit("intake-read:site", 600, HOUR)) return json({ error: "slow" }, 429);
      await addWords(record, String(body.words ?? ""), locale);
      const fresh = await currentDraft();
      return json({ draft: fresh ? await draftView(fresh) : null });
    }
    case "remove-file":
      await removeFile(record, String(body.fileId ?? "").slice(0, 40));
      return json({ draft: await draftView((await currentDraft()) ?? record) });
    case "save": {
      const saved = await saveCorrections(record, body);
      return json({ draft: await draftView(saved), missing: missingFor(saved) });
    }
    case "code": {
      const saved = await saveCorrections(record, body);
      const missing = missingFor(saved);
      if (missing.length) return json({ error: "missing", missing }, 400);
      // Each code costs money and rings a stranger's phone if the number is wrong.
      if (!allowHit(`intake-code:${ip}`, 6, HOUR) || !allowHit(`intake-code:${record._id}`, 6, HOUR)) return json({ error: "slow" }, 429);
      return json({ code: await sendCode(saved) });
    }
    case "confirm": {
      if (!allowHit(`intake-confirm:${ip}`, 20, HOUR)) return json({ error: "slow" }, 429);
      const answer = await confirmDraft(record, { code: String(body.code ?? "").replace(/\D/g, "").slice(0, 6), password: String(body.password ?? "").slice(0, 200) });
      if (!answer.ok) return json({ error: answer.why }, 400);
      const target = answer.account === "none" && !(await draftSignedIn()) ? `/${locale}/plan/${answer.reference}` : `/${locale}/portal/patient?case=${answer.reference}&done=case`;
      const response = json({ next: target });
      const cookie = openedCookie(request.cookies.get(OPENED_COOKIE)?.value, answer.reference);
      response.cookies.set(cookie.name, cookie.value, cookie.options);
      return response;
    }
    case "later": {
      if (!allowHit(`intake-later:${ip}`, 5, HOUR) || !allowHit(`intake-later:${record._id}`, 3, HOUR)) return json({ error: "slow" }, 429);
      return json({ sent: await sendResumeLink(record, String(body.email ?? "").trim().slice(0, 200), locale) });
    }
    default:
      return json({ error: "action" }, 400);
  }
}

async function draftSignedIn(): Promise<boolean> {
  const { currentPatient } = await import("@/lib/patient-auth");
  return Boolean(await currentPatient().catch(() => null));
}
