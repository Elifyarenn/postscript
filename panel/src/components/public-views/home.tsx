import type { SessionUser } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { getSiteSettings } from "@/services/site-settings";
import { SiteJsonLd } from "@/components/site-json-ld";
import { issueExtrasFor } from "@/lib/issue-extras";
import { listIssueArticleSelection, listPublishedIssues, listRecentArticles } from "@/services/public";
import { listWriterAreasWithQuota } from "@/services/writer-areas";
import { HomePage, type HomeIssue } from "@/components/homepage";
import { SiteShell } from "@/components/site-shell";

/** The issue the designs announce, shown until the first issue is published. */
const FIRST_ISSUE: HomeIssue = {
  number: 1,
  published: false,
  title: "OBSESSION",
  titleLang: "en",
  theme: null,
  href: "/magazine",
};

/**
 * The magazine front page (D-086), for a member or, with `user` null, the
 * cached copy every visitor without a session is served (D-351).
 */
export async function HomeView({ user }: { user: SessionUser | null }) {
  const [issues, areas, settings, recent] = await Promise.all([
    listPublishedIssues(),
    listWriterAreasWithQuota(),
    getSiteSettings(),
    listRecentArticles(6),
  ]);

  // Only an issue readers can open is ever on the banner: an issue in the
  // making is not announced or previewed here (D-401, replacing D-390)
  const newest = issues[0];
  const issue: HomeIssue = newest
    ? {
        number: newest.number,
        published: true,
        title: newest.title,
        titleLang: issueExtrasFor(newest.number)?.titleLang,
        theme: newest.theme,
        href: `/magazine/issues/${newest.number}`,
      }
    : FIRST_ISSUE;
  const selection = newest ? await listIssueArticleSelection(newest.number, 6) : [];

  return (
    <SiteShell user={user} bleed>
      <SiteJsonLd siteUrl={env().SITE_URL} settings={settings} />
      <HomePage
        issue={issue}
        areas={areas.map((area) => area.name)}
        extras={issueExtrasFor(issue.number)}
        // Banned accounts get no member menu either (SiteShell), so no player
        member={Boolean(user && !user.isBanned)}
        recent={recent}
        selection={selection}
        archive={issues.map((row) => ({
          number: row.number,
          title: row.title,
          publishedAt: row.publishedAt,
          coverUrl:
            row.coverPageId && row.coverPageMediaId
              ? `/api/issue-pages/${row.coverPageId}/media/${row.coverPageMediaId}?w=720`
              : null,
        }))}
      />
    </SiteShell>
  );
}
