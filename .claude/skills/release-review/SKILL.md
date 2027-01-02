---
name: release-review
description: Review the current branch's changes before a push or merge for the Shifain site: run the checks, read the diff for security and privacy problems, and report findings by severity. Use when asked to review a change, get a PR ready, or check a branch before merging. Stops before any merge or deploy.
---

# Release review (Shifain)

Reviews one branch against `origin/main` and reports. It never merges, deploys, pushes, or changes production settings: those need Rohit's own ask.

## Steps

1. **Scope.** Run `git fetch origin main` and `git diff --stat origin/main...HEAD`, then read the full diff. Leave out generated files; `AGENTS.md` is written by `next dev` and must not be in the diff.
2. **Checks.** Run `scripts/check.sh` (add `--build` before a merge). It runs tsc, eslint (no new warnings beyond the baseline of 29) and `npm test`. Record the actual output. Don't call a check passed unless you ran it.
3. **Security and privacy pass on the diff.** For each changed file, check:
   - **Server actions (`"use server"`) and API routes:** the first thing must be a guard: `isAuthenticated`, `guard`, `deskCase`/`work`, `ownedCase`/`patientCase`/`act`/`mine`, `caseFromForm`, or a token lookup. Login, sign-up and application forms are public: they need `allowHit` rate limits and length caps.
   - **Patient data:** reports, passports, tickets and visa files are only served through `/api/patient/report` (ownership plus a fresh code) or `/api/admin/report` (desk access). Never through `/api/media`, and never cached publicly.
   - **Uploads:** they go through `addCaseFiles` or `uploadForStep`, so the file's bytes decide its type (`sniffMediaType`) and size is capped.
   - **Redirects:** they stay on the site; `back` values are built from known paths, not taken from the form.
   - **Secrets:** no secret values in code, logs or `NEXT_PUBLIC_*` variables. Nothing changes `WHATSAPP_INBOUND_KEY` or Twilio webhooks.
   - **Copy:** no invented facts, certifications or policies, and no specific country named on the website.
4. **Report.** List findings as **blocking**, **should fix** or **note**, each with `file:line`, the evidence and the fix. Then give the check results as actually run. End with what was not verified (for example, pages that need the database).

## Failure handling

If a check fails, say which one and show the first error. Don't weaken a test, skip it, or raise the warning baseline to get green.
