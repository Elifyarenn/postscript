/**
 * Where a panel link opens in PostScript Team (D-409). Pushes and inbox rows
 * carry the web path; only the panel paths below become app screens, anything
 * else opens the inbox. The server checks access again when the screen loads.
 */
const UUID = "[0-9a-f-]{36}";

const ROUTES: [RegExp, (match: RegExpExecArray) => string][] = [
  [/^\/(writer|editor|admin)$/, () => "/"],
  [/^\/writer\/topics$/, () => "/writer/topics"],
  [/^\/writer\/articles$/, () => "/writer/articles"],
  [new RegExp(`^/writer/articles/(${UUID})$`), (m) => `/writer/article/${m[1]}`],
  [/^\/writer\/agreement$/, () => "/writer/agreement"],
  [/^\/(writer|editor)\/announcements$/, () => "/duyurular"],
  [/^\/editor\/articles$/, () => "/editor/articles"],
  [new RegExp(`^/editor/articles/(${UUID})$`), (m) => `/editor/article/${m[1]}`],
  [/^\/editor\/topics$/, () => "/editor/topics"],
  [/^\/editor\/issues$/, () => "/admin/issues"],
  [/^\/admin\/applications$/, () => "/admin/applications"],
  [/^\/admin\/cizimler$/, () => "/admin/illustrations"],
  [/^\/admin\/audit$/, () => "/admin/audit"],
  [/^\/admin\/announcements$/, () => "/admin/announcements"],
  [/^\/admin\/community\/reports$/, () => "/admin/community?tab=reports"],
  [new RegExp(`^/admin/users/(${UUID})$`), (m) => `/admin/user/${m[1]}`],
  [/^\/admin\/agreements$/, () => "/admin/agreements"],
  [/^\/admin\/agreements\/imza$/, () => "/admin/awaiting-uploads"],
  [/^\/(editor|admin)\/mail$/, () => "/editor/mail"],
  [/^\/editor\/media$/, () => "/editor/media"],
  [/^\/cizer$/, () => "/cizer"],
  [/^\/cizer\/cizimler$/, () => "/cizer/drawings"],
];

export function appRouteFor(href: string | null | undefined): string | null {
  if (!href) return null;
  const path = href.split(/[?#]/)[0]!;
  for (const [pattern, build] of ROUTES) {
    const match = pattern.exec(path);
    if (match) return build(match);
  }
  return null;
}
