/**
 * Which pages third-party analytics may see, and how their address is
 * reported. Pure, so it is tested directly (scripts/test/visitors.test.mts).
 */

/** Pages with health data or an identity on them: never session-recorded. */
const PRIVATE = /^\/(?:[a-z]{2}(?:-[a-z]+)?\/)?(portal|plan|admin|coordinator)(\/|$)/i;

/** Session recording (Clarity) is allowed on public pages only. */
export function isRecordedPath(pathname: string): boolean {
  const path = (pathname || "/").split(/[?#]/)[0];
  return !PRIVATE.test(path);
}

/**
 * The address sent to Google Analytics: no query string or fragment, and a
 * case number replaced, so "/en/plan/UZ12345" is reported as "/en/plan/case".
 */
export function trackingPathOf(pathname: string): string {
  const path = (pathname || "/").split(/[?#]/)[0] || "/";
  return path
    .replace(/^(\/(?:[a-z]{2}(?:-[a-z]+)?\/)?plan\/)(?!results$|wizard$)[^/]+/i, "$1case")
    .replace(/\b[A-Z]{2}\d{4,}\b/g, "case")
    .slice(0, 200);
}
