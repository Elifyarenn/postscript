/**
 * Build-time configuration. Only non-secret values may live here: anything
 * prefixed EXPO_PUBLIC_ is compiled into the app bundle and readable by anyone.
 */
const DEFAULT_ORIGIN = "https://www.postscriptmag.com";

function cleanOrigin(raw: string | undefined): string {
  const value = (raw ?? "").trim().replace(/\/+$/, "");
  // Plain http is only acceptable for a developer's own machine
  if (/^https:\/\//.test(value) || /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|192\.168\.)/.test(value)) return value;
  return DEFAULT_ORIGIN;
}

/** The panel's origin; the API, the web pages and the pictures all live under it. */
export const SITE_ORIGIN = cleanOrigin(process.env.EXPO_PUBLIC_SITE_ORIGIN);

export const API_BASE = `${SITE_ORIGIN}/api/mobile/v1`;

/** Expo project id for push tokens; set by EAS when the project is linked. */
export const EAS_PROJECT_ID = process.env.EXPO_PUBLIC_EAS_PROJECT_ID ?? null;

export const APP_VERSION = "1.0.0";
