import type { SessionUser } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { getSiteSettings } from "@/services/site-settings";
import { SiteJsonLd } from "@/components/site-json-ld";
import { issueExtrasFor } from "@/lib/issue-extras";
import { listPublishedIssues } from "@/services/public";
import { getActiveIssue } from "@/services/active-issue";
import { pickBannerIssue } from "@/lib/home-issue";
import { issueHasPages } from "@/services/issue-pages";
import { listWriterAreasWithQuota } from "@/services/writer-areas";
import { HomePage, type HomeIssue } from "@/components/homepage";
import { SiteShell } from "@/components/site-shell";

/** The issue the designs announce, shown until the first issue is published. */
const FIRST_ISSUE: HomeIssue = {
  number: 1,
  published: false,
  title: "Obsession",
  titleLang: "en",
  theme: "Bırakamadıklarımız",
  href: "/magazine",
};

/**
 * The magazine front page (D-086), for a member or, with `user` null, the
 * cached copy every visitor without a session is served (D-351).
 */
export async function HomeView({ user }: { user: SessionUser | null }) {
  const [issues, areas, settings, active] = await Promise.all([
    listPublishedIssues(),
    listWriterAreasWithQuota(),
    getSiteSettings(),
    getActiveIssue(),
  ]);

  // The issue being made is announced on the banner while it is not out yet;
  // once it is published the newest issue takes the banner back (D-390)
  const banner = pickBannerIssue(issues[0], active, active ? await issueHasPages(active.id) : false);
  const issue: HomeIssue = banner
    ? {
        number: banner.issue.number,
        published: !banner.upcoming,
        title: banner.issue.title,
        titleLang: issueExtrasFor(banner.issue.number)?.titleLang,
        theme: banner.issue.theme,
        href: `/magazine/issues/${banner.issue.number}`,
      }
    : FIRST_ISSUE;

  return (
    <SiteShell user={user} bleed>
      <SiteJsonLd siteUrl={env().SITE_URL} settings={settings} />
      <HomePage
        issue={issue}
        areas={areas.map((area) => area.name)}
        extras={issueExtrasFor(issue.number)}
        // Banned accounts get no member menu either (SiteShell), so no player
        member={Boolean(user && !user.isBanned)}
      />
    </SiteShell>
  );
}
