import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PortalShell, SignOutButton, type NavItem } from "@/components/hospital-portal/PortalShell";
import { portalData } from "@/lib/hospital-portal-session";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";
import { hospitalLogoutAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Hospital partner portal", robots: { index: false, follow: false } };

export default async function HospitalPortalLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const { user, scope, cases, tasks } = await portalData(locale);
  const base = `/${locale}/portal/hospital`;
  const nav: NavItem[] = [
    { key: "overview", href: base, label: "Overview" },
    { key: "tasks", href: `${base}/tasks`, label: "Tasks", count: tasks.length },
    { key: "cases", href: `${base}/cases`, label: "Cases", count: cases.filter((item) => item.stage === "to-answer" || item.stage === "answer-again").length },
    { key: "visa", href: `${base}/visa`, label: "Visa letters", count: tasks.filter((task) => task.kind === "visa-letter").length },
    { key: "schedule", href: `${base}/schedule`, label: "Schedule" },
    { key: "hospitals", href: `${base}/hospitals`, label: scope.hospitals.length > 1 ? "Hospitals" : "Hospital" },
    { key: "profile", href: `${base}/profile`, label: "Profile & contacts" },
  ];
  return (
    <PortalShell
      title={scope.group?.name ?? scope.hospitals[0]?.name ?? user.name}
      userName={user.name}
      nav={nav}
      signOut={
        <form action={hospitalLogoutAction}>
          <input type="hidden" name="locale" value={locale} />
          <SignOutButton />
        </form>
      }
    >
      {children}
    </PortalShell>
  );
}
