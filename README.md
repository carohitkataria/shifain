# Shifain

Marketing site for Shifain — medical journeys **to India**, planned with AI assistance and
run end to end. Built with Next.js (App Router), TypeScript and Tailwind CSS v4.

The homepage is driven entirely by a content store that a non-developer edits and publishes
from `/admin`.

## Getting started

```bash
npm install
cp .env.example .env.local   # set ADMIN_PASSWORD and ADMIN_SECRET
npm run dev
```

- Site: http://localhost:3000 (redirects to a language, e.g. `/en`)
- Control panel: http://localhost:3000/admin

## Languages

English, Russian (`ru`) and Uzbek (`uz`). The site is generic — no country is singled out in
the copy or the enquiry form.

Language is chosen for the visitor in this order, and is always overridable from the header:

1. an explicit choice, remembered in the `shifain_locale` cookie
2. the country they are browsing from (`x-vercel-ip-country` / `cf-ipcountry` / `x-country-code`)
3. their `Accept-Language` header
4. English

Country→language mapping lives in `src/lib/i18n.ts` (`COUNTRY_LOCALE`); add a row there to
serve a new region a language it already has. Every piece of homepage copy is stored per
language; a blank translation falls back to English.

## Homepage control panel (`/admin`)

Sign in at `/admin/login` with the admin ID (`ADMIN_ID`, "admin" if unset) and `ADMIN_PASSWORD`.
Coordinators use the same page with their email and the password from Partner logins, and land
on the coordinator desk at `/coordinator`. The sidebar groups the areas — Overview, Site content, and Patients
& partners — and each group folds away, with the choice remembered per browser. Every page carries
its save button beside the title. Repeatable lists (paragraphs, badges, FAQ rows) can be added to
and removed from in place: both are submitted by the same form as the fields, so a half-written
paragraph is never lost to an accidental "Add". A hamburger-driven sidebar groups the areas, so new ones can be
added to `GROUPS` in `src/lib/admin-groups.ts` without touching the chrome. The panel can:

- **show, hide and reorder** every homepage section
- **publish the text and numbers** of each section, in all three languages
- **reset** back to the copy that ships with the code

Editors are generated from the content tree, so any field added to `SiteContent` becomes
editable automatically — there is no second schema to keep in sync.

### Where content lives

| | |
|---|---|
| `src/lib/content-types.ts` | shape of the homepage content |
| `src/lib/default-content.ts` | the copy that ships with the code (frozen at runtime) |
| MongoDB `site_content` | what the admin panel publishes (a draft and the published version) |
| `src/lib/store.ts` | reads/writes the store and merges it over the defaults |

Published content lives in one MongoDB document, `site_content`. An older
`content/homepage.json` (or `SHIFAIN_CONTENT_PATH`) is imported once, the first time the
database is used, and is otherwise not read.

Because the marketing pages are statically rendered per language, publishing calls
`revalidatePath("/", "layout")` so the live pages pick up the change.

## The homepage

The first screen has one main action, **Upload my reports**, and one other way in, "I have no
reports". One Help button floats beside it. Partner links live in the footer and on
`/[locale]/partners`.

Notable pieces:

- **Star clusters** (`src/components/Star.tsx`) present features and USPs as points radiating
  from a hub, collapsing to a connected spine on narrow screens.
- **The journey path** (`src/components/Trail.tsx`) is a winding road on wide screens and a
  vertical trail on phones.
- **The package builder** (`src/components/PackageBuilder.tsx`) lets a visitor drop optional
  travel items (flights, stay, transfers) and recalculates the estimate live.
- **Treatment cards** link through to `/[locale]/treatments/[slug]`, generated from the same
  content the admin panel edits.
- **Logins**: patients sign in from the header; doctors from the footer or the partners page.

## The patient's seven steps

`src/lib/flow-rules.ts` decides which step a case is on, whose turn it is and which parts of
the app are open: can you help me · do you understand my case · my options · do I trust it ·
getting there · in India · recovery at home. The patient's home shows that one step with one
main button. Nothing about travel opens before the patient accepts a hospital's price.

1. **Opening a case** (`src/components/CaseIntake.tsx`, `/api/intake`, `src/lib/intake-flow.ts`).
   The patient agrees, uploads reports (10 files, 14 MB each, 25 MB together) or writes the
   problem. AI reads each file into one case file, only what the report states
   (`src/lib/case-reader-rules.ts`). They check it, answer at most three questions, and a code to
   their mobile opens the case and account. Until then it is a draft; the team sees unfinished
   ones under Leads.
2. **Checking.** Unclear values are marked red or amber. A coordinator compares them with the
   original page on the case's **Case file** tab; a file cannot go to a hospital unchecked.
3. **Choosing** (`src/lib/case-options.ts`). Four hospitals are shown first. The one starred for
   the disease (Hospitals → rates) is suggested; between starred ones, the higher commission
   under Partners decides. Commission never leaves the server, and the page and the terms say
   that Shifain may earn one.
4. **The hospital's reply.** The file, without name or number, goes as a private 30-day link to
   the international desk email on the hospital's record. The price it gives is the "Confirmed
   price"; everything before is an "Estimate". It learns who the patient is once they accept.

Doctors, laboratories and clinics named on reports are kept under Leads as possible partners,
with nothing about the patient beside them.

The older `/api/enquiry` route still serves the booking form on hospital and doctor pages.

## Portals

The **patient account** (`/[locale]/portal/patient`) is live: plan, calendar, to-do, messages,
reports, family, travel and stay, payments, translator and settings. The **doctor portal** is
live: a referring doctor signs in at `/[locale]/portal/doctor`, refers a patient with their
reports, and follows every case they have sent. The **hospital portal** is not built yet; the
site links "Partner with us" instead. Logins are created in the admin panel under
**People → Partner logins**, or from the command line with `npm run db:partner`.

## Who signs in, and how

| Who | Where | With what |
|---|---|---|
| Owner | `/admin/login` | `ADMIN_ID` and `ADMIN_PASSWORD` |
| Coordinator | `/admin/login`, then `/coordinator` | email and password, created in admin under Partner logins |
| Referring doctor | `/[locale]/portal/doctor` | email and password, created in admin |
| Patient | `/[locale]/portal/patient` | mobile number or email with a password, or a six-digit code to either |

The patient's email route asks for an address, sends a code, and answers
identically whether or not that address has a case — so the page cannot be used
to find out who is a patient here. With no mail provider configured the code is
still issued and shown to a coordinator to read out, rather than a sign-in that
silently cannot work. WhatsApp OTP slots in beside it later: the code issuing
and checking in `src/lib/patient-auth.ts` is already independent of how the code
is delivered.

## Language

The site opens in the language that fits the country the visitor is
browsing from, and every language stays in the header switcher.

## Reports

Uploaded files are part of the patient's record and are **kept for good**.
Nothing deletes them on a timer; they go only when the team deletes the case in
the console. The one exception: files of an unfinished request where the patient
did not give consent are deleted after 30 days, and nothing else is. Older versions deleted them after 30 days through a MongoDB TTL
index; at start-up (`src/instrumentation.ts`) the app removes that index and the
database rule that required an expiry date, if a database still has them.

## The AI plan

A patient uploads their reports on the homepage; a partner doctor uploads them on their portal.
Either way the case is opened immediately and the reports are read by Claude
(`src/lib/ai/plan.ts`) against the treatment catalogue in the database. The patient lands on
`/[locale]/plan/<reference>` while that happens and the page fills itself in.

Three rules hold the planner in place:

- **It chooses, it does not invent.** The disease, treatment and specialty codes it may return are
  a JSON-schema enum built from the catalogue, and the length of stay comes from `matching_rules`.
- **It never prices anything.** The estimate is looked up in `price_bands` and labelled as
  research; a figure only becomes a quote when a hospital supplies one under a signed tie-up.
- **It is not a diagnosis.** It reads what the reports already say, flags anything needing
  emergency care where the patient is now, and says what it still needs to see. A treating doctor
  confirms the plan within 48 hours.

It also picks the city we would most likely place the case in, and says whether this patient is
likely to be well enough for a day out. When they are — and only for treatments the catalogue
marks tour-friendly — the plan offers what is worth seeing from that city, as package lines the
patient adds or drops like any other. Dental work in Gurgaon offers the Red Fort; nothing on a
cancer or transplant pathway offers anything.

If the planner fails or no API key is set, the case is still opened and marked for a coordinator —
a patient who has uploaded their reports is never dropped. A plan still "drafting" after five
minutes (the server restarted mid-plan) is settled by whoever reads the case next: back to the
earlier plan, or handed to a coordinator, and the team is alerted once.

Report files are stored in MongoDB until the case is deleted (see Reports above); each file's type is taken
from its own bytes, never from the browser's label.

## Managing the catalogue

Admin → Catalogue holds all 126 hospitals and every doctor record: add, edit and
delete, search by name, filter by city and stage. A doctor can be mapped to as
many hospitals as they actually work at, each with an optional rota — day, times,
slot length — so a plan can suggest an appointment that exists rather than one we
invented. Every field of that rota is optional, because most of it is unknown
until a partnership is live.

**Import a sheet** takes pasted CSV for hospitals, doctors, or doctor-to-hospital
mappings with days. Column names are matched loosely, so `Speciality`,
`Department` and `specialtyCode` all land in the same place. Importing never
publishes: rows arrive as research and stay invisible to patients until someone
signs a tie-up and publishes them by hand.

## Environment

| variable | purpose |
|---|---|
| `ADMIN_ID` | the owner's sign-in ID at `/admin/login`; "admin" if unset |
| `ADMIN_PASSWORD` | password for `/admin` (required in production) |
| `ADMIN_SECRET` | signs the admin session cookie; 16+ chars, required in production |
| `PARTNER_SECRET` | signs the partner-portal session cookie; falls back to `ADMIN_SECRET` |
| `MONGODB_URI` | catalogue and case database; without it the plan and portals are unavailable |
| `MONGODB_DB` | database name, default `shifain` |
| `ANTHROPIC_API_KEY` | reads uploaded reports and writes the plan |
| `RESEND_API_KEY` | sends the patient sign-in code; without it a coordinator reads the code out |
| `MAIL_FROM` | the address that code comes from |
| `SHIFAIN_CONTENT_PATH` | where published content is stored |
| `SHIFAIN_ENQUIRY_LOG` | where enquiries are appended |
| `SHIFAIN_NOINDEX` | set to `1` on preview deployments to keep them out of search engines |
| `BASE_URL` | the public address, e.g. `https://shifain.com`; links, redirects and the sitemap use it |
| `ALLOWED_HOSTS` | extra host names the site answers on (comma-separated); others are never redirected to |
| `TRUSTED_PROXY_HOPS` | proxies you add in front of Render's, so the client address is read correctly (default 0) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | "Sign in with Google" for patients |
| `GEMINI_API_KEY` | the chat, the planner and page translation (Claude is the fallback) |
| `OPS_EMAIL` | where team alerts go when no ops email is set in Settings |

`GET /api/health` answers 200 while the database responds (503 otherwise) — point an uptime
monitor and Render's health check at it. Signed in as the owner it also lists which services
are configured.

## Theme

Brand colour is the Omnivest violet (`--color-brand: #7c3aed`), with a very light violet as the
alternating section background (`--color-surface-muted: #f8f6fe`). The design's other colours are
unchanged: navy ink for headings and dark bands, saffron for primary marketing calls to action,
green for confirmations and accreditation. All of it is defined once in the `@theme` block of
`src/app/globals.css`.

## Preview deployments

A preview service on Render tracks the development branch and redeploys on every
push, so the site can be reviewed in a browser without installing anything.

Set `SHIFAIN_NOINDEX=1` on any deployment that is not production: `robots.txt`
then disallows everything and every page is served with `X-Robots-Tag:
noindex, nofollow`. Both are decided per request, so the flag can be flipped
without rebuilding.

## Telling search engines about changes

`.github/workflows/indexnow.yml` runs daily and sends Bing and Yandex, through IndexNow, the public
pages that are new, changed or removed. To send pages at once, use Actions → indexnow → Run workflow.
The key is the `.txt` file in `public/`; it is public by design. Google does not take part and reads
the sitemap.

## Scripts

```bash
npm run dev        # development server
npm run build      # production build
npm start          # serve the production build
npm run typecheck  # TypeScript, no emit
npm run lint       # ESLint
npm test           # the planner's contract, the rules, and the assistant's test conversations

# The assistant's 54 test conversations (scripts/test/assistant-scenarios/),
# on an in-memory database: scripted AI replies by default, real ones with --live.
npm run test:assistant
npm run test:assistant -- --live              # needs GEMINI_API_KEY and/or ANTHROPIC_API_KEY
npm run test:assistant -- --only price --verbose

# The owner console, driven in a real browser (needs a running server):
npm i --no-save playwright-core
node scripts/test/admin-panel.mjs

# The homepage, opening a case, legal pages and headers (FULL=1 needs a test database):
FULL=1 BASE_URL=http://localhost:3000 node scripts/test/site-flow.mjs

npm run db:seed    # load src/data/catalogue into MongoDB
npm run db:partner -- --email dr@example.com --name "Dr A Rao" --role doctor
```
