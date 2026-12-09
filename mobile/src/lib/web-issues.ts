/**
 * Issues 1 and 2 are read in the app through the web reader (D-412): no native
 * pages, no download, no offline copy. From issue 3 on the native reader and
 * its offline copy are used. All issues stay in one archive either way.
 */
export const WEB_READER_ISSUES: readonly number[] = [1, 2];

export function readsOnWeb(issue: number): boolean {
  return WEB_READER_ISSUES.includes(issue);
}

/**
 * Whether the in-app web view may load an address: only the site's own reader
 * and game pages and what they load (pictures, scripts, API calls). Anything
 * else is refused, so nothing leaves the app for an outside browser, and
 * download addresses never start a download.
 */
export function mayLoadInWebView(url: string, origin: string, issue: number): boolean {
  if (url === "about:blank") return true;
  if (!url.startsWith(`${origin}/`)) return false;
  const path = url.slice(origin.length).split("#")[0]!;
  if (/\.pdf(\?|$)/i.test(path) || /\/(download|indir)(\/|\?|$)/i.test(path)) return false;
  return (
    path.startsWith(`/magazine/issues/${issue}/oku`) ||
    path.startsWith(`/oyun?sayi=${issue}`) ||
    path === "/oyun" ||
    path.startsWith("/_next/") ||
    path.startsWith("/api/")
  );
}
