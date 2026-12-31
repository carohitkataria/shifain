import { NextResponse, type NextRequest } from "next/server";
import { publicUrl } from "@/lib/origin";
import { isDatabaseConfigured } from "@/lib/db";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n";
import { draftForToken, rememberDraft } from "@/lib/intake-flow";

/** The "finish later" link from the email: opens the draft in this browser again. */
export async function GET(request: NextRequest) {
  const record = isDatabaseConfigured() ? await draftForToken(request.nextUrl.searchParams.get("token") ?? "") : null;
  if (record) await rememberDraft(record._id);
  const locale = record && isLocale(record.locale) ? record.locale : DEFAULT_LOCALE;
  const response = NextResponse.redirect(publicUrl(request, `/${locale}/case${record ? "?continue=1" : ""}`), 303);
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
