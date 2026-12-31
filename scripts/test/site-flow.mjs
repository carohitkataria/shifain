/**
 * Drives the parts of the public site a patient actually touches: opening a
 * case from the homepage, the pages they click through to, the
 * legal pages, missing pages, and the safety rules around them (headers,
 * redirects, the form's consent and spam field).
 *
 *   npm run build && npm start &      (or npm run dev)
 *   BASE_URL=http://localhost:3000 node scripts/test/site-flow.mjs
 *   FULL=1 with a test database also fills the case in, up to the mobile code.
 *
 * Playwright: uses the installed `playwright` (or playwright-core with CHROME_PATH).
 */
let chromium;
try {
  // PLAYWRIGHT_MODULE: a path to a global install (ES modules ignore NODE_PATH).
  ({ chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright"));
} catch {
  ({ chromium } = await import("playwright-core"));
}

// localhost, not 127.0.0.1: Next aliases the loopback IP to "localhost" in
// its own redirects, so serving one and fetching the other looks cross-origin.
const BASE = process.env.BASE_URL || "http://localhost:3210";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
let bad = 0;
const check = (ok, label, extra = "") => {
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? ` :: ${extra}` : ""}`);
};

for (const width of [390, 1280]) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: "Asia/Almaty" });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && !/favicon|DevTools/.test(m.text()) && errors.push(m.text()));
  await page.goto(`${BASE}/en`, { waitUntil: "networkidle" });

  // The homepage: upload a report, or ask for a quote. Neither starts before the patient agrees.
  const uploadCard = page.locator("#upload-reports");
  await uploadCard.getByRole("button", { name: "Upload your report" }).click();
  check(await page.locator("#upload-consent-error").isVisible(), `${width}px  uploading without consent is refused, with a reason`);
  check((await uploadCard.locator('a[href$="/terms#reports"]').count()) === 1, `${width}px  the upload links its terms`);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.check("#upload-consent")]);
  check(chooser.isMultiple(), `${width}px  agreeing opens the file picker, for several files`);
  const quote = page.locator("#quote-form");
  for (const id of ["quote-name", "quote-country", "quote-city", "quote-phone", "quote-problem"]) check(await page.locator(`#${id}`).isVisible(), `${width}px  the quote form asks ${id}`);
  check((await page.inputValue("#quote-country")) === "Kazakhstan", `${width}px  the country is filled in from the time zone`);
  await page.fill("#quote-name", "TEST Flow");
  await page.selectOption("#quote-country", "Uzbekistan");
  check((await quote.locator('input[name="dial"]').inputValue()) === "+998", `${width}px  the country fills in its dialling code`);
  await page.fill("#quote-phone", "901234567");
  await page.fill("#quote-problem", "Knee pain");
  await quote.locator('button[type="submit"]').click();
  check(page.url() === `${BASE}/en` && (await page.locator("#quote-consent:invalid").count()) === 1, `${width}px  no quote is sent before consent`);
  const quoteTrap = await quote.locator('input[name="website"]').boundingBox();
  check(Boolean(quoteTrap) && quoteTrap.x + quoteTrap.width < 0, `${width}px  the quote form's spam field is off screen`);
  const homeOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(homeOverflow <= 0, `${width}px  homepage has no horizontal overflow`, `${homeOverflow}px`);

  // Files chosen on the homepage arrive on the case page, read there one by one.
  const taken = [];
  await page.route("**/api/intake", (route) => (route.request().method() === "POST" ? route.fulfill({ json: { draft: { reference: "T", words: null, helper: null, email: "", signedIn: false, questions: [], file: { values: {}, marks: {}, sources: {}, labs: [], files: [], names: [] } } } }) : route.fulfill({ json: { draft: null } })));
  await page.route("**/api/intake/file", (route) => { taken.push(route.request().postData()?.match(/filename="([^"]+)"/)?.[1]); return route.fulfill({ json: { title: "Report", date: null, readable: true } }); });
  await chooser.setFiles([1, 2].map((n) => ({ name: `r${n}.pdf`, mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") })));
  await page.waitForURL("**/en/case");
  await page.waitForTimeout(1200);
  check(taken.sort().join() === "r1.pdf,r2.pdf", `${width}px  both files travel to the case page`, taken.join());
  await page.unroute("**/api/intake");
  await page.unroute("**/api/intake/file");

  // The case page on its own: two ways in, and nothing starts before the patient agrees.
  await page.goto(`${BASE}/en/case`, { waitUntil: "networkidle" });
  const form = page.locator("main");
  const upload = form.getByRole("button", { name: "Upload my reports" });
  const tell = form.getByRole("button", { name: /tell you the problem/ });
  check((await upload.isVisible()) && (await tell.isVisible()), `${width}px  both ways to start are offered`);
  await tell.click();
  check(await page.locator("#intake-consent-error").isVisible(), `${width}px  starting without consent is refused, with a reason`);
  check((await form.getByRole("textbox", { name: /problem/i }).count()) === 0, `${width}px  nothing can be sent before consent`);
  const trap = await form.locator('input[name="website"]').boundingBox();
  check(Boolean(trap) && trap.x + trap.width < 0, `${width}px  the spam field is there and off screen`, JSON.stringify(trap));
  await page.check("#intake-consent");
  check((await page.locator("#intake-consent-error").count()) === 0, `${width}px  agreeing clears the message`);
  await tell.click();
  const words = form.locator("textarea").first();
  check(await words.isVisible(), `${width}px  then the problem can be written`);

  // With a database the whole way to the mobile code is walked (FULL=1); it leaves a draft behind.
  if (process.env.FULL) {
    await words.fill("My knee hurts on stairs; my doctor says I need a replacement.");
    await form.getByRole("button", { name: "Continue" }).click();
    const confirm = form.getByRole("button", { name: /confirm and continue/i }).last();
    await confirm.waitFor();
    check(await page.locator("#f-summary").inputValue().then((text) => text.includes("My knee hurts on stairs")), `${width}px  their words are shown back to them`);
    await confirm.click();
    await page.waitForTimeout(700);
    const wrong = await page.locator("#f-name").boundingBox();
    check((await page.locator("#f-name").getAttribute("aria-invalid")) === "true" && Boolean(wrong) && wrong.y > 0 && wrong.y < 820, `${width}px  a missing name is marked and on screen`, JSON.stringify(wrong));
    await page.fill("#f-name", "TEST Flow");
    await page.selectOption("#f-country", "Uzbekistan");
    await page.fill("#f-phone", "+998 90 123 45 67");
    await confirm.click();
    let asked = 0;
    for (; asked < 5; asked++) {
      const skip = form.getByRole("button", { name: /skip/i });
      await page.waitForTimeout(1200);
      if (!(await skip.count())) break;
      await skip.click();
    }
    check(asked > 0 && asked <= 3, `${width}px  at most three questions`, String(asked));
    check(await form.getByText("90 123 45 67", { exact: false }).first().isVisible(), `${width}px  the number is shown before a code is sent`);
  }

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(overflow <= 0, `${width}px  the case page has no horizontal overflow`, `${overflow}px`);
  check(errors.length === 0, `${width}px  no console errors`, errors[0] ?? "");
  await context.close();
}

const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();

// Pages the patient can click through to, including the legal pages the footer links.
for (const [path, needle] of [
  ["/en/hospitals", "Hospitals"],
  ["/en/doctors", "Doctors"],
  ["/en/treatments", "Cardiac care"],
  ["/en/conditions", "Conditions"],
  ["/en/faq", "Frequently asked questions"],
  ["/en/privacy", "Privacy policy"],
  ["/en/terms", "Terms of use"],
  ["/ru/privacy", "Политика конфиденциальности"],
  ["/en/portal/patient/login", "Welcome back"],
  ["/en/portal/doctor/login", "sign"],
]) {
  const response = await page.goto(BASE + path, { waitUntil: "networkidle" });
  check(response.status() === 200 && (await page.getByText(needle, { exact: false }).first().isVisible()), `${path} loads`);
}
await page.goto(`${BASE}/en`, { waitUntil: "networkidle" });
for (const href of ["/en/privacy", "/en/terms"]) {
  check((await page.locator(`footer a[href="${href}"]`).count()) > 0, `the footer links ${href}`);
}
check((await page.locator('footer a[href*="/portal/hospital"]').count()) === 0, "no 'Hospital login' while the hospital portal is not open");

// The treatments page draws icons, never their names.
await page.goto(`${BASE}/en/treatments`, { waitUntil: "networkidle" });
const cardText = await page.locator("main").innerText();
check(!/\n(heart|ribbon|bone|brain)\n/.test(`\n${cardText}\n`), "treatment cards show icons, not icon names");

// Missing pages are 404, branded, in the visitor's language.
for (const [path, needle] of [["/en/no-such-page", "find that page"], ["/ru/no-such-page", "Такой страницы нет"], ["/wp-login.php", ""]]) {
  const response = await page.goto(BASE + path, { waitUntil: "networkidle" });
  check(response.status() === 404, `${path} is a 404`, String(response.status()));
  if (needle) check(await page.getByText(needle).first().isVisible(), `${path} says so in its language`);
}

// Security headers on every response.
const headers = (await page.request.get(`${BASE}/en`)).headers();
for (const name of ["strict-transport-security", "x-frame-options", "x-content-type-options", "referrer-policy", "content-security-policy", "permissions-policy"]) {
  check(Boolean(headers[name]), `header ${name}`, headers[name] ?? "missing");
}

// A forged host never becomes a redirect target.
const forged = await page.request.get(`${BASE}/`, { headers: { "x-forwarded-host": "evil.example" }, maxRedirects: 0 });
check(!/evil\.example/.test(forged.headers().location ?? ""), "a forged X-Forwarded-Host is not followed", forged.headers().location ?? "");

// The sitemap lists the pages with their language versions.
const sitemap = await page.request.get(`${BASE}/sitemap.xml`);
check(sitemap.ok() && /hreflang/.test(await sitemap.text()), "sitemap.xml exists with hreflang links");

// Health check answers.
const health = await page.request.get(`${BASE}/api/health`);
check([200, 503].includes(health.status()) && "ok" in (await health.json()), "/api/health answers", String(health.status()));

// Language follows the country the visitor is browsing from.
for (const [country, expected] of [["UZ", "/uz"], ["RU", "/ru"], ["NG", "/en"], ["KZ", "/ru"]]) {
  const fresh = await browser.newContext({ extraHTTPHeaders: { "x-vercel-ip-country": country } });
  const p = await fresh.newPage();
  await p.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  check(new URL(p.url()).pathname.startsWith(expected), `a visitor from ${country} lands on ${expected}`, p.url());
  await fresh.close();
}

await browser.close();
console.log(bad === 0 ? "\nALL CHECKS PASSED" : `\n${bad} CHECK(S) FAILED`);
process.exit(bad === 0 ? 0 : 1);
