import { NextResponse, type NextRequest } from "next/server";
import { publicUrl } from "@/lib/origin";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n";
import { isDatabaseConfigured } from "@/lib/db";
import { currentPatient } from "@/lib/patient-auth";
import { getCase, linkCaseToAccount } from "@/lib/cases";
import { activateDraft } from "@/lib/case-flow";
import { isPatientOf } from "@/lib/access-rules";
import { attributeFromCookie } from "@/lib/referrals";
import { OPENED_COOKIE, openedCookie } from "@/lib/case-access";
import { DRAFT_COOKIE, waitingDraft } from "@/lib/contact-gate";

/**
 * The patient signed in (or confirmed a code) after a request that was kept
 * as a draft because its phone or email was already registered. When the
 * signed-in person is that phone or email's owner, the draft opens and they
 * go to their account's home, which shows the plan being prepared; otherwise it stays a draft for the team to see. The
 * cookie is cleared either way, so this never loops.
 */
export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("locale") ?? "";
  const locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const portal = `/${locale}/portal/patient`;
  // The draft this browser kept, or one named in the link (a plan page): who may open it is checked below.
  const named = (request.nextUrl.searchParams.get("ref") ?? "").toUpperCase();
  const reference = (await waitingDraft()) ?? (/^[A-Z0-9-]{5,40}$/.test(named) ? named : null);

  let target = portal;
  let opened: string | null = null;
  let keepCookie = false;
  if (reference && isDatabaseConfigured()) {
    const identity = await currentPatient().catch(() => null);
    const record = await getCase(reference).catch(() => null);
    if (!identity && record?.status === "draft") {
      // Not signed in yet: to the sign-in page, the draft still waiting.
      target = `/${locale}/portal/patient/login?verify=case`;
      keepCookie = true;
    } else if (identity && record?.status === "draft" && isPatientOf(identity, record) && (await activateDraft(record._id))) {
      if (identity.kind === "email") await linkCaseToAccount(record._id, identity.email).catch(() => undefined);
      await attributeFromCookie(record, "link");
      // Signed in: to the account's home, where the plan is shown being prepared.
      target = `/${locale}/portal/patient?case=${record._id}&done=case`;
      opened = record._id;
    } else if (record?.status === "draft" && record.intake && !record.intake.confirmedAt) {
      // Reports uploaded but never confirmed: back to the form that has them, not to an account.
      target = `/${locale}#quote-form`;
    } else if (record?.status === "draft") {
      target = `${portal}?done=draft-other`;
    }
  }

  const response = NextResponse.redirect(publicUrl(request, target), 303);
  if (!keepCookie) response.cookies.set(DRAFT_COOKIE, "", { path: "/", maxAge: 0 });
  if (opened) {
    const cookie = openedCookie(request.cookies.get(OPENED_COOKIE)?.value, opened);
    response.cookies.set(cookie.name, cookie.value, cookie.options);
  }
  return response;
}
