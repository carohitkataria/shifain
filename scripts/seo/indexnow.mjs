/**
 * Tells IndexNow (Bing, Yandex and the engines they share with; not Google)
 * which public pages are new, changed or gone since the last run.
 *
 *   node scripts/seo/indexnow.mjs            # what changed, against STATE_FILE
 *   ALL=true node scripts/seo/indexnow.mjs   # every page in the sitemap
 *   URLS="https://shifain.com/en/faq …"      # exactly these pages
 *   DRY_RUN=true                             # print, send nothing
 *
 * Run daily by .github/workflows/indexnow.yml. The key is public by design:
 * it only proves that whoever submits can put a file on this site.
 */
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

const KEY = "c55ac07ed95eac5b9069a07f9cf20627";
const SITE = (process.env.SITE_URL || "https://shifain.com").replace(/\/+$/, "");
const ENDPOINT = process.env.INDEXNOW_ENDPOINT || "https://api.indexnow.org/indexnow";
const STATE_FILE = process.env.STATE_FILE || ".indexnow-state.json";
const DRY_RUN = process.env.DRY_RUN === "true";
const MAX_PER_POST = 10_000;

const get = (url) =>
  fetch(url, { headers: { "user-agent": "ShifainIndexNow/1.0 (+https://shifain.com)" }, signal: AbortSignal.timeout(30_000) });

/** What a reader or a search engine sees: title, description and the words in <main>. Scripts and markup do not count. */
function fingerprint(html) {
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "";
  const description = html.match(/<meta name="description" content="([^"]*)"/i)?.[1] ?? "";
  const main = (html.match(/<main[\s\S]*<\/main>/i)?.[0] ?? html)
    .replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");
  return createHash("sha256").update(`${title}\n${description}\n${main}`).digest("hex").slice(0, 16);
}

async function sitemapUrls() {
  const response = await get(`${SITE}/sitemap.xml`);
  if (!response.ok) throw new Error(`The sitemap answered ${response.status}`);
  const urls = [...(await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].trim());
  if (!urls.length) throw new Error("The sitemap is empty");
  return [...new Set(urls)];
}

/** Every page's fingerprint, a few at a time so the live server barely notices. Pages that fail are left out. */
async function fingerprints(urls) {
  const found = {};
  const queue = [...urls];
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      for (let url = queue.shift(); url; url = queue.shift()) {
        try {
          const response = await get(url);
          if (response.ok) found[url] = fingerprint(await response.text());
          else console.log(`::warning::${url} answered ${response.status}, skipped`);
        } catch (error) {
          console.log(`::warning::${url} did not answer (${error.message}), skipped`);
        }
      }
    }),
  );
  return found;
}

/** The site and its database are answering (/api/health is 200 only while the database responds). */
async function requireHealthy() {
  const response = await get(`${SITE}/api/health`);
  if (!response.ok) throw new Error(`The site's health check answered ${response.status}. Nothing sent.`);
}

/** A page is gone only when its own address says so: 404, 410, or Next's not-found page, which can stream with a 200 but is always noindex. */
async function isGone(url) {
  try {
    const response = await get(url);
    if (response.status === 404 || response.status === 410) return true;
    return response.ok && /<meta name="robots" content="noindex/i.test(await response.text());
  } catch {
    return false;
  }
}

async function submit(urls) {
  if (!urls.length) return console.log("Nothing to submit.");
  console.log(`${DRY_RUN ? "Would submit" : "Submitting"} ${urls.length} page(s):\n${urls.map((url) => `  ${url}`).join("\n")}`);
  if (DRY_RUN) return;
  const file = await get(`${SITE}/${KEY}.txt`);
  if (!file.ok || (await file.text()).trim() !== KEY) throw new Error(`${SITE}/${KEY}.txt is not live. Deploy the site first.`);
  for (let start = 0; start < urls.length; start += MAX_PER_POST) {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: new URL(SITE).host, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList: urls.slice(start, start + MAX_PER_POST) }),
      signal: AbortSignal.timeout(30_000),
    });
    // 200: accepted. 202: accepted, the key is still being checked.
    if (response.status !== 200 && response.status !== 202) throw new Error(`IndexNow answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
    console.log(`IndexNow answered ${response.status}.`);
  }
}

async function main() {
  const asked = (process.env.URLS ?? "").split(/[\s,]+/).filter(Boolean);
  if (asked.length) {
    const foreign = asked.filter((url) => !url.startsWith(`${SITE}/`));
    if (foreign.length) throw new Error(`Not pages of ${SITE}: ${foreign.join(", ")}`);
    return submit([...new Set(asked)]);
  }

  await requireHealthy();
  const urls = await sitemapUrls();
  const before = await readFile(STATE_FILE, "utf8").then(JSON.parse, () => null);
  const known = Object.keys(before ?? {});
  // The sitemap silently leaves out a group (all doctors, say) when its query fails. A big drop stops
  // the run; for a smaller one, each missing page is asked below whether it is really gone.
  if (known.length && urls.length < known.length * 0.7) throw new Error(`The sitemap fell from ${known.length} to ${urls.length} pages. Nothing sent.`);

  const now = await fingerprints(urls);
  if (Object.keys(now).length < urls.length * 0.7) throw new Error("Too many pages did not answer. Nothing sent.");
  const listed = new Set(urls);
  const missing = known.filter((url) => !listed.has(url));
  const removed = [];
  for (const url of missing) if (await isGone(url)) removed.push(url);
  if (missing.length > removed.length) console.log(`::warning::${missing.length - removed.length} page(s) left the sitemap but still answer; kept for the next run.`);
  // Hospital and doctor pages also say "not found" when the database fails, so it must still be up now.
  await requireHealthy();
  const changed = Object.keys(now).filter((url) => before?.[url] !== now[url]);
  console.log(`${urls.length} pages in the sitemap; ${changed.length} new or changed, ${removed.length} removed.`);

  await submit(process.env.ALL === "true" ? [...urls, ...removed] : [...changed, ...removed]);
  if (DRY_RUN) return;
  // A page that did not answer, or is not confirmed gone, keeps its old fingerprint for the next run.
  const gone = new Set(removed);
  const kept = Object.fromEntries(known.filter((url) => !gone.has(url) && !now[url]).map((url) => [url, before[url]]));
  await writeFile(STATE_FILE, JSON.stringify({ ...kept, ...now }));
}

main().catch((error) => {
  console.log(`::error::${error.message}`);
  process.exitCode = 1;
});
