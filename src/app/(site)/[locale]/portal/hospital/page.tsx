import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { getContent } from "@/lib/store";
import { currentPartner } from "@/lib/partner-auth";
import { isDatabaseConfigured } from "@/lib/db";
import { loadHospitalPortal, type BranchSummary } from "@/lib/hospital-portal";
import { HOSPITAL_COPY as C } from "@/lib/hospital-portal-copy";
import { mediaUrl } from "@/lib/media";
import { t } from "@/lib/localize";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";
import { hospitalLogoutAction } from "./actions";

export const dynamic = "force-dynamic";

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
      <p className="text-2xl font-extrabold tracking-tight text-ink">{value}</p>
      <p className="mt-0.5 text-xs font-bold uppercase tracking-wider text-ink-soft">{label}</p>
    </div>
  );
}

function Branch({ branch, locale }: { branch: BranchSummary; locale: Locale }) {
  const facts = [
    branch.beds ? `${branch.beds} ${t(C.beds, locale)}` : null,
    branch.yearEstablished ? `${t(C.established, locale)} ${branch.yearEstablished}` : null,
    branch.gallery ? `${branch.gallery} ${t(C.photos, locale)}` : null,
  ].filter(Boolean);
  const empty = branch.specialties.length === 0 && branch.doctors === 0 && branch.accreditations.length === 0;

  return (
    <li className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-line">
      {branch.coverId ? (
        // eslint-disable-next-line @next/next/no-img-element -- stored upload, served by our own route
        <img src={mediaUrl(branch.coverId)} alt="" width={1600} height={600} loading="lazy" decoding="async" className="h-36 w-full object-cover" />
      ) : null}
      <div className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {branch.logoId ? (
              // eslint-disable-next-line @next/next/no-img-element -- stored upload, served by our own route
              <img src={mediaUrl(branch.logoId)} alt="" width={48} height={48} decoding="async" className="h-12 w-12 flex-none rounded-lg bg-white object-contain p-1 ring-1 ring-line" />
            ) : null}
            <div className="min-w-0">
              <h3 className="text-lg font-extrabold leading-snug text-ink">{branch.name}</h3>
              <p className="text-sm text-ink-soft">{[branch.address, branch.city, branch.state].filter(Boolean).join(", ")}</p>
            </div>
          </div>
          <span
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${branch.listed ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200" : "bg-surface-muted text-ink-soft ring-1 ring-line"}`}
          >
            {t(branch.listed ? C.listed : C.notListed, locale)}
          </span>
        </div>

        {facts.length ? <p className="mt-2 text-sm text-ink-soft">{facts.join(" · ")}</p> : null}

        {empty ? (
          <p className="mt-3 text-sm leading-relaxed text-ink-soft">{t(C.nothingYet, locale)}</p>
        ) : (
          <dl className="mt-4 grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <dt className="text-xs font-bold uppercase tracking-wider text-ink-soft">
                {t(C.specialties, locale)} ({branch.specialties.length})
              </dt>
              <dd className="mt-1.5 flex flex-wrap gap-1.5">
                {branch.specialties.map((item) => (
                  <span
                    key={item.code}
                    title={item.centreOfExcellence ? t(C.centreOfExcellence, locale) : undefined}
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${item.centreOfExcellence ? "bg-brand text-white" : "bg-brand-tint text-brand-deep"}`}
                  >
                    {item.name ? t(item.name, locale) : item.code}
                  </span>
                ))}
              </dd>
            </div>
            <div className="space-y-3">
              <div>
                <dt className="text-xs font-bold uppercase tracking-wider text-ink-soft">{t(C.doctors, locale)}</dt>
                <dd className="mt-1 text-sm text-ink">
                  <span className="font-bold">{branch.doctors}</span>
                  {branch.doctors ? <span className="text-ink-soft"> · {branch.doctorsListed} {t(C.doctorsListed, locale)}</span> : null}
                </dd>
              </div>
              {branch.accreditations.length ? (
                <div>
                  <dt className="text-xs font-bold uppercase tracking-wider text-ink-soft">{t(C.accreditations, locale)}</dt>
                  <dd className="mt-1 text-sm font-semibold text-ink">{branch.accreditations.join(", ")}</dd>
                </div>
              ) : null}
            </div>
          </dl>
        )}

        <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold">
          {branch.listed ? (
            <Link href={`/${locale}/hospitals/${encodeURIComponent(branch.id)}`} className="text-brand hover:underline">
              {t(C.viewPage, locale)} →
            </Link>
          ) : null}
          {branch.website ? (
            <a href={branch.website} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
              {t(C.website, locale)} ↗
            </a>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export default async function HospitalPortalPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  if (!isDatabaseConfigured()) redirect(`/${locale}/portal/hospital/login`);

  const user = await currentPartner().catch(() => null);
  if (!user || user.role !== "hospital") redirect(`/${locale}/portal/hospital/login`);

  const [content, portal] = await Promise.all([getContent(), loadHospitalPortal(user)]);
  const { group, branches } = portal;
  const cities = new Set(branches.map((branch) => branch.city)).size;
  const doctors = branches.reduce((sum, branch) => sum + branch.doctors, 0);
  const title = group?.name ?? branches[0]?.name ?? user.name;

  return (
    <>
      <Header content={content} locale={locale} path="/portal/hospital" />

      <main className="bg-surface-muted px-4 py-8 sm:py-12">
        <div className="mx-auto w-full max-w-5xl space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand">{t(C.eyebrow, locale)}</p>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{title}</h1>
              <p className="mt-0.5 text-sm text-ink-soft">{user.name}</p>
            </div>
            <form action={hospitalLogoutAction}>
              <input type="hidden" name="locale" value={locale} />
              <button type="submit" className="btn btn-secondary min-h-11 !py-2 text-sm">
                {t(C.signOut, locale)}
              </button>
            </form>
          </div>

          {branches.length === 0 ? (
            <p className="rounded-2xl bg-white p-6 text-sm text-ink-soft shadow-sm ring-1 ring-line">{t(C.noHospitals, locale)}</p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat value={branches.length} label={t(C.statBranches, locale)} />
                <Stat value={branches.filter((branch) => branch.listed).length} label={t(C.statListed, locale)} />
                <Stat value={cities} label={t(C.statCities, locale)} />
                <Stat value={doctors} label={t(C.statDoctors, locale)} />
              </div>

              <section aria-labelledby="enquiries" className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line sm:p-6">
                <h2 id="enquiries" className="text-lg font-extrabold text-ink">{t(C.enquiriesTitle, locale)}</h2>
                <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-soft">{t(C.enquiriesEmpty, locale)}</p>
              </section>

              <section aria-labelledby="branches" className="space-y-4">
                <div>
                  <h2 id="branches" className="text-xl font-extrabold text-ink">{t(C.branchesTitle, locale)}</h2>
                  <p className="mt-1 max-w-3xl text-sm leading-relaxed text-ink-soft">{t(C.branchesBody, locale)}</p>
                </div>
                <ul className="grid gap-4 md:grid-cols-2">
                  {branches.map((branch) => (
                    <Branch key={branch.id} branch={branch} locale={locale} />
                  ))}
                </ul>
                <p className="text-sm text-ink-soft">{t(C.partialList, locale)}</p>
              </section>
            </>
          )}
        </div>
      </main>

      <Footer content={content} locale={locale} />
    </>
  );
}
