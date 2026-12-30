import { Panel, PortalFrame, PortalHeading } from "@/components/portal/PortalFrame";
import { CaseIntake } from "@/components/CaseIntake";
import { ACCOUNT_COPY } from "@/lib/portal-patient-copy";
import { portalPage, type PortalPageProps } from "@/lib/patient-portal-page";
import { t } from "@/lib/localize";

export const dynamic = "force-dynamic";

/** Starting another case from inside the portal: the same upload-first form as the website, with their own number offered. */
export default async function PortalNewCase(props: PortalPageProps) {
  const { locale, content, data } = await portalPage(props);
  return (
    <PortalFrame content={content} locale={locale} data={data} section="new">
      <PortalHeading title={t(ACCOUNT_COPY.newCaseTitle, locale)} lead={t(ACCOUNT_COPY.newCaseLead, locale)} />
      <Panel className="max-w-3xl">
        <CaseIntake locale={locale} />
      </Panel>
    </PortalFrame>
  );
}
