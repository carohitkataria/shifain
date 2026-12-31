import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { currentPartner, type PartnerUser } from "./partner-auth";
import { isDatabaseConfigured } from "./db";
import { casesFor, scopeOf, visitsFor, type HospitalCase, type Scope } from "./hospital-work";
import { tasksFor, type Task, type Visit } from "./hospital-work-rules";
import type { Locale } from "./i18n";

export type PortalData = { user: PartnerUser; scope: Scope; cases: HospitalCase[]; visits: Visit[]; tasks: Task[]; today: string; /** When the request was read, for "due in" words. */ now: number };

/**
 * Everything a hospital portal page shows, read once per request (the layout
 * and the page share it). Signed out, or not a hospital login: to the sign-in.
 */
export const portalData = cache(async (locale: Locale): Promise<PortalData> => {
  if (!isDatabaseConfigured()) redirect(`/${locale}/portal/hospital/login`);
  const user = await currentPartner().catch(() => null);
  if (!user || user.role !== "hospital") redirect(`/${locale}/portal/hospital/login`);
  const now = Date.now();
  const today = new Date(now).toISOString().slice(0, 10);
  const scope = await scopeOf(user);
  const [cases, visits] = await Promise.all([casesFor(scope), visitsFor(scope, today)]);
  return { user, scope, cases, visits, tasks: tasksFor(cases, visits), today, now };
});

/** The hospital's name for a branch id, for lists that span a group. */
export const branchName = (scope: Scope, id: string) => scope.hospitals.find((item) => item._id === id)?.name ?? id;
