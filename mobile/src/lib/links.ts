/**
 * Maps the web's paths (what notifications, pushes and shared links carry) to
 * the app's routes. Only these shapes are accepted; anything else returns
 * null, so a stored or pushed href can never open an arbitrary screen or an
 * outside address (no open redirects).
 */
import { SITE_ORIGIN } from "./config";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const HANDLE = "[a-z0-9_.]{1,40}";
const SLUG = "[a-z0-9-]{1,200}";
const TOKEN = "[A-Za-z0-9_-]{16,200}";

type Rule = { pattern: RegExp; to: (match: RegExpExecArray, query: URLSearchParams) => string | null };

const RULES: Rule[] = [
  { pattern: new RegExp(`^/social/posts/(${UUID})$`), to: (m) => `/post/${m[1]}` },
  { pattern: new RegExp(`^/social/u/(${HANDLE})$`), to: (m) => `/u/${m[1]}` },
  { pattern: new RegExp(`^/social/messages/(${HANDLE})$`), to: (m) => `/messages/${m[1]}` },
  { pattern: /^\/social\/messages$/, to: () => "/mesajlar" },
  { pattern: new RegExp(`^/social/communities/(${SLUG})$`), to: (m) => `/community/${m[1]}` },
  { pattern: /^\/social\/notifications$/, to: () => "/notifications" },
  { pattern: /^\/social\/bookmarks$/, to: () => "/bookmarks" },
  { pattern: /^\/social\/?$/, to: () => "/" },
  { pattern: new RegExp(`^/magazine/articles/(${SLUG})$`), to: (m) => `/article/${m[1]}` },
  { pattern: new RegExp(`^/magazine/authors/(${SLUG})$`), to: (m) => `/author/${m[1]}` },
  {
    pattern: /^\/magazine\/issues\/(\d{1,9})\/oku$/,
    to: (m, q) => {
      const page = q.get("s");
      return page && new RegExp(`^${UUID}$`).test(page) ? `/reader/${m[1]}?s=${page}` : `/reader/${m[1]}`;
    },
  },
  { pattern: /^\/magazine\/issues\/(\d{1,9})$/, to: (m) => `/issue/${m[1]}` },
  { pattern: /^\/magazine\/issues$/, to: () => "/archive" },
  { pattern: /^\/magazine\/?$/, to: () => "/dergi" },
  {
    pattern: /^\/verify-email$/,
    to: (_m, q) => {
      const token = q.get("token");
      return token && new RegExp(`^${TOKEN}$`).test(token) ? `/auth/verify?token=${token}` : null;
    },
  },
  {
    pattern: /^\/verify-email\/change$/,
    to: (_m, q) => {
      const token = q.get("token");
      return token && new RegExp(`^${TOKEN}$`).test(token) ? `/auth/email-change?token=${token}` : null;
    },
  },
  {
    pattern: /^\/reset-password$/,
    to: (_m, q) => {
      const token = q.get("token");
      return token && new RegExp(`^${TOKEN}$`).test(token) ? `/auth/reset?token=${token}` : null;
    },
  },
];

/**
 * A web href (`/social/posts/…`, or a full https://www.postscriptmag.com URL,
 * or a postscript:// URL) → an app route, or null when it is not one of ours.
 */
export function appRouteFor(href: string | null | undefined): string | null {
  if (!href || href.length > 600) return null;
  let path = href.trim();
  let search = "";

  const site = SITE_ORIGIN.replace(/^https?:\/\//, "");
  const absolute = /^(https?):\/\/([^/?#]+)(\/[^?#]*)?(\?[^#]*)?/.exec(path);
  if (absolute) {
    const host = absolute[2]!.toLowerCase();
    if (host !== site && host !== "www.postscriptmag.com" && host !== "postscriptmag.com") return null;
    path = absolute[3] ?? "/";
    search = absolute[4] ?? "";
  } else {
    const scheme = /^postscript:\/\/\/?([^?#]*)(\?[^#]*)?/.exec(path);
    if (scheme) {
      path = `/${scheme[1] ?? ""}`;
      search = scheme[2] ?? "";
    } else {
      const local = /^(\/[^?#]*)(\?[^#]*)?$/.exec(path);
      if (!local) return null;
      path = local[1]!;
      search = local[2] ?? "";
    }
  }

  // The app's own routes (from a push the app built itself) pass through as they are
  if (isAppRoute(path)) return path + (search && /^\/reader\//.test(path) ? sanitizeReaderQuery(search) : "");

  const query = new URLSearchParams(search.replace(/^\?/, ""));
  for (const rule of RULES) {
    const match = rule.pattern.exec(path);
    if (match) return rule.to(match, query);
  }
  return null;
}

const APP_ROUTE = new RegExp(
  `^/(post/${UUID}|u/${HANDLE}|messages/${HANDLE}|community/${SLUG}|article/${SLUG}|author/${SLUG}|issue/\\d{1,9}|reader/\\d{1,9}|notifications|bookmarks|archive|communities|categories|moderation)$`,
);

function isAppRoute(path: string): boolean {
  return APP_ROUTE.test(path);
}

function sanitizeReaderQuery(search: string): string {
  const page = new URLSearchParams(search.replace(/^\?/, "")).get("s");
  return page && new RegExp(`^${UUID}$`).test(page) ? `?s=${page}` : "";
}

/** The public web address of an app route, for the share sheet. */
export function webUrlFor(route: { kind: "article" | "author" | "issue" | "reader" | "post" | "member"; id: string; page?: string }): string {
  switch (route.kind) {
    case "article":
      return `${SITE_ORIGIN}/magazine/articles/${route.id}`;
    case "author":
      return `${SITE_ORIGIN}/magazine/authors/${route.id}`;
    case "issue":
      return `${SITE_ORIGIN}/magazine/issues/${route.id}`;
    case "reader":
      return `${SITE_ORIGIN}/magazine/issues/${route.id}/oku${route.page ? `?s=${route.page}` : ""}`;
    case "post":
      return `${SITE_ORIGIN}/social/posts/${route.id}`;
    case "member":
      return `${SITE_ORIGIN}/social/u/${route.id}`;
  }
}

/** Where a sign-in may send the reader back to: only app routes, never a URL. */
export function safeReturnTo(value: string | string[] | undefined | null): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return null;
  if (raw === "/" || /^\/(dergi|kesfet|mesajlar|profil|settings|anon|categories|communities)(\/[a-z-]+)?$/.test(raw)) return raw;
  const path = raw.split("?")[0]!;
  return isAppRoute(path) ? raw.replace(/\?(?!s=[0-9a-f-]{36}$).*$/, "") : null;
}
