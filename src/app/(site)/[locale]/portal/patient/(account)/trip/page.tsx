import { AppShell, href } from "@/components/patient-app/AppShell";
import { AppIcon } from "@/components/patient-app/AppIcon";
import { fmtDay } from "@/components/patient-app/view";
import { loadApp, type AppProps } from "@/lib/patient-app";
import { hospitalChoices, startHospital, tripOf } from "@/lib/trip";
import { type TripProblem } from "@/lib/trip-rules";
import { TripPlanner } from "@/components/patient-app/TripPlanner";
import { visaPathOf } from "@/lib/visa";
import { APP } from "@/lib/patient-app-copy";
import { TRIP } from "@/lib/trip-copy";
import { t } from "@/lib/localize";
import { tripAction } from "../../trip-actions";

export const dynamic = "force-dynamic";

/**
 * "Plan your trip", laid out like a package planner (TripPlanner): the trip
 * day by day, tabs for flights and dates, hospital, stay, car and extras, and
 * a summary with Save draft / Send. Saved as a draft on the case; sent to the
 * coordinator when they are ready, who confirms each part. The visa has its
 * own page, linked from Extras.
 */
export default async function TripPage(props: AppProps) {
  const app = await loadApp(props);
  const { locale, record } = app;
  const raw = (await props.searchParams) as Record<string, string | undefined>;
  if (!record) {
    return (
      <AppShell app={app} section="trip">
        <p className="a-card a-pad">{t(APP.noCase, locale)}</p>
      </AppShell>
    );
  }
  const isPatient = app.portal.viewer?.role === "patient";
  const saved = tripOf(record as { trip?: never });
  const hospitals = await hospitalChoices(record as never);
  // The hospital tab starts on the latest choice: the patient's own, or the coordinator's later change.
  const start = startHospital(record as never);
  const trip = start && hospitals.some((item) => item._id === start) ? { ...saved, hospitalId: start } : saved;
  const problems = (raw.check ?? "").split(",").filter((item): item is TripProblem => item in TRIP.problem);
  const visaPath = visaPathOf(record);
  const stamp = (iso: string | null) => (iso ? fmtDay(iso, locale) : "");
  return (
    <AppShell app={app} section="trip" wide>
      <p className="a-tiny a-muted">{t(TRIP.lead, locale)}</p>
      {raw.ok ? (
        <p className="a-hint" role="status">
          <AppIcon name="check" />
          <span>{t(raw.ok === "sent" ? TRIP.sentOk : TRIP.savedOk, locale)}</span>
        </p>
      ) : null}
      {raw.err === "slow" ? (
        <p className="a-hint a-alert" role="alert">
          <AppIcon name="alert" />
          <span>{t(TRIP.slow, locale)}</span>
        </p>
      ) : null}
      {problems.length ? (
        <p className="a-hint a-alert" role="alert">
          <AppIcon name="alert" />
          <span>
            {raw.notsent ? `${t(TRIP.notSent, locale)} ` : ""}
            {problems.map((problem) => t(TRIP.problem[problem], locale)).join(" · ")}
          </span>
        </p>
      ) : null}
      {trip.savedAt ? (
        <p className="a-tiny a-muted">{t(trip.status === "sent" ? TRIP.sent(stamp(trip.sentAt)) : TRIP.draft(stamp(trip.savedAt)), locale)}</p>
      ) : null}

      <TripPlanner
        locale={locale}
        reference={record._id}
        key={trip.savedAt ?? "new"}
        initial={trip}
        hospitals={hospitals}
        itinerary={record.plan?.itinerary ?? []}
        problems={problems}
        editable={isPatient}
        today={app.today}
        action={tripAction}
        visa={visaPath !== "none" ? { href: href(app, "visa") } : null}
        stayDays={record.plan?.stay?.daysInCountry ?? null}
      />
    </AppShell>
  );
}
