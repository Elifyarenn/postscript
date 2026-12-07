/**
 * Read models for the public API (§10).
 *
 * Nothing in here needs a session, and nothing in here may leak private data:
 * an author's e-mail, legal name and birth date never appear in a response.
 * A withdrawn article answers 410, anything else unpublished answers 404.
 */
import { profileHref } from "@/lib/profile-link";
import { safeExternalUrl } from "@/lib/issue-hotspots";
import "server-only";
import { and, asc, count, desc, eq, ilike, inArray, isNotNull, isNull, or } from "drizzle-orm";
import { alias, type PgColumn } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db } from "@/db/client";
import { articles, issuePages, issues, media, rightsGrants, users } from "@/db/schema";
import { gone, notFound } from "@/lib/errors";
import { markdownToPlainText, renderMarkdown } from "@/lib/markdown";
import { containsPattern } from "@/lib/search";

/** The reading screen's search box and category links (D-112). */
export const articleFilterSchema = z.strictObject({
  query: z.string().trim().max(100).optional(),
  category: z.string().trim().max(100).optional(),
});

/**
 * The community profile an admin assigned the article to (D-402). The byline
 * links there and nowhere else (D-405); with none it is plain text.
 */
const profileUsers = alias(users, "profile_users");

function bylineHref(username: string | null): string | null {
  return username ? `/social/u/${encodeURIComponent(username)}` : null;
}

/**
 * How many published articles each category holds, most first — the profile
 * page's side column (D-113). Counts only: which article is in which category
 * is already public on the reading screen.
 */
export async function listCategoryCounts(): Promise<{ category: string; count: number }[]> {
  const rows = await db
    .select({ category: articles.category, count: count() })
    .from(articles)
    .leftJoin(issues, eq(articles.issueId, issues.id))
    .where(
      and(
        eq(articles.status, "published"),
        isNull(articles.deletedAt),
        isNotNull(articles.category),
        outsideAdminOnlyIssue,
      ),
    )
    .groupBy(articles.category)
    .orderBy(desc(count()), asc(articles.category));

  return rows.flatMap((row) =>
    row.category ? [{ category: row.category, count: Number(row.count) }] : [],
  );
}

/**
 * An article outside the admin-only working issue (D-240). Since the magazine
 * opened to logged-out readers (D-257) a published article inside that issue
 * would otherwise be readable by anyone. Needs `issues` left-joined.
 */
const outsideAdminOnlyIssue = or(isNull(articles.issueId), eq(issues.adminOnly, false))!;

/** Shown when an article has a byline we are not allowed to fill in. */
const ANONYMOUS_BYLINE = "İsimsiz";

/** Where an article starts in its issue's reader, and that page's picture (D-401). */
export type StartPage = { href: string; pageId: string; mediaId: string | null };

/**
 * The first page linked to each article, in an issue anyone may open. An
 * article whose issue is closed, or that no page carries, has none: its web
 * page then simply offers no "read in the magazine" link.
 */
async function startPagesFor(articleIds: string[]): Promise<Map<string, StartPage>> {
  const found = new Map<string, StartPage>();
  if (articleIds.length === 0) return found;
  const rows = await db
    .select({
      articleId: issuePages.articleId,
      pageId: issuePages.id,
      mediaId: issuePages.imageMediaId,
      issueNumber: issues.number,
    })
    .from(issuePages)
    .innerJoin(issues, eq(issuePages.issueId, issues.id))
    .where(
      and(
        inArray(issuePages.articleId, articleIds),
        eq(issues.status, "published"),
        eq(issues.adminOnly, false),
        isNull(issues.deletedAt),
      ),
    )
    .orderBy(asc(issuePages.position));
  for (const row of rows) {
    if (!row.articleId || found.has(row.articleId)) continue;
    found.set(row.articleId, {
      href: `/magazine/issues/${row.issueNumber}/oku?s=${row.pageId}`,
      pageId: row.pageId,
      mediaId: row.mediaId,
    });
  }
  return found;
}

/**
 * Join condition for the signed rights grant of an article. The partial unique
 * index on `rights_grants` allows one live grant per article, so this matches
 * at most one row and no aliasing or grouping is needed.
 */
export function signedGrantFor(articleId: PgColumn) {
  return and(eq(rightsGrants.articleId, articleId), eq(rightsGrants.status, "signed"));
}

/**
 * The name an article may actually be published under (D-076).
 *
 * A legal name is only public when the writer chose it themselves: the
 * `byline_choice` they signed on the rights grant is the consent, and the
 * signing flow already refuses `pen_name` from someone with no pen name. With
 * no signed choice the pen name is the only safe answer, and where there is
 * none either the byline stays anonymous.
 *
 * The old fallback was `penName ?? displayName`, which published the legal name
 * of every writer who had not set a pen name — against the CLAUDE.md rule that
 * the public API returns no real name, and without anyone having agreed to it.
 */
export function publicByline(row: {
  penName: string | null;
  displayName: string;
  bylineChoice: "real_name" | "pen_name" | null;
}): string {
  if (row.bylineChoice === "real_name") return row.displayName;
  return row.penName ?? ANONYMOUS_BYLINE;
}

/** The only author fields that may ever be public. */
function publicAuthor(row: {
  penName: string | null;
  displayName: string;
  penNameSlug: string | null;
  bio: string | null;
  socialLinks: unknown;
  bylineChoice: "real_name" | "pen_name" | null;
}) {
  return {
    name: publicByline(row),
    slug: row.penNameSlug,
    bio: row.bio,
    socialLinks: safeSocialLinks(row.socialLinks),
  };
}

/** Only http(s) addresses leave the API (D-253); older rows predate that check. */
function safeSocialLinks(links: unknown): Record<string, string> | null {
  if (!links || typeof links !== "object") return null;
  const entries = Object.entries(links as Record<string, unknown>).flatMap(([platform, raw]) => {
    const url = typeof raw === "string" ? safeExternalUrl(raw) : null;
    return url ? [[platform, url] as const] : [];
  });
  return entries.length > 0 ? Object.fromEntries(entries) : null;
}

export async function listPublishedIssues() {
  const rows = await db
    .select({
      number: issues.number,
      title: issues.title,
      theme: issues.theme,
      blurb: issues.blurb,
      publishedAt: issues.publishedAt,
      coverKey: media.storageKey,
      // The issue's first page is its cover as the reader shows it (D-400)
      coverPageId: issuePages.id,
      coverPageMediaId: issuePages.imageMediaId,
    })
    .from(issues)
    .leftJoin(media, eq(issues.coverMediaId, media.id))
    .leftJoin(issuePages, and(eq(issuePages.issueId, issues.id), eq(issuePages.position, 1)))
    // The working issue is never public, whatever its status says (D-240)
    .where(and(eq(issues.status, "published"), eq(issues.adminOnly, false), isNull(issues.deletedAt)))
    .orderBy(desc(issues.number));

  return rows;
}

export async function getPublishedIssue(number: number) {
  const issueRows = await db
    .select({
      number: issues.number,
      title: issues.title,
      theme: issues.theme,
      publishedAt: issues.publishedAt,
      id: issues.id,
    })
    .from(issues)
    .where(
      and(
        eq(issues.number, number),
        eq(issues.status, "published"),
        eq(issues.adminOnly, false),
        isNull(issues.deletedAt),
      ),
    )
    .limit(1);

  const issue = issueRows[0];
  if (!issue) throw notFound("Sayı bulunamadı.");

  const contents = await db
    .select({
      title: articles.title,
      slug: articles.slug,
      summary: articles.summary,
      orderInIssue: articles.orderInIssue,
      publishedAt: articles.publishedAt,
      penName: users.penName,
      displayName: users.displayName,
      authorSlug: users.penNameSlug,
      bylineChoice: rightsGrants.bylineChoice,
      profileUsername: profileUsers.username,
    })
    .from(articles)
    .leftJoin(users, eq(articles.authorId, users.id))
    .leftJoin(profileUsers, and(eq(articles.profileUserId, profileUsers.id), isNull(profileUsers.deletedAt)))
    .leftJoin(rightsGrants, signedGrantFor(articles.id))
    .where(
      and(eq(articles.issueId, issue.id), eq(articles.status, "published"), isNull(articles.deletedAt)),
    )
    .orderBy(asc(articles.orderInIssue), asc(articles.publishedAt));

  return {
    number: issue.number,
    title: issue.title,
    theme: issue.theme,
    publishedAt: issue.publishedAt,
    articles: contents.map((row) => ({
      title: row.title,
      slug: row.slug,
      summary: row.summary,
      order: row.orderInIssue,
      publishedAt: row.publishedAt,
      author: row.displayName
        ? publicByline({
            penName: row.penName,
            displayName: row.displayName,
            bylineChoice: row.bylineChoice,
          })
        : null,
      authorSlug: row.authorSlug,
      authorHref: bylineHref(row.profileUsername),
    })),
  };
}

/**
 * A published article, rendered. A withdrawn one throws `gone` so the route can
 * answer 410 rather than pretending it never existed (§8).
 */
export async function getPublicArticle(slug: string) {
  const rows = await db
    .select({
      id: articles.id,
      title: articles.title,
      slug: articles.slug,
      summary: articles.summary,
      bodyMarkdown: articles.bodyMarkdown,
      referencesMarkdown: articles.referencesMarkdown,
      status: articles.status,
      category: articles.category,
      publishedAt: articles.publishedAt,
      updatedAt: articles.updatedAt,
      issueNumber: issues.number,
      issueTitle: issues.title,
      issueAdminOnly: issues.adminOnly,
      penName: users.penName,
      displayName: users.displayName,
      penNameSlug: users.penNameSlug,
      bio: users.bio,
      socialLinks: users.socialLinks,
      bylineChoice: rightsGrants.bylineChoice,
      profileUsername: profileUsers.username,
    })
    .from(articles)
    .leftJoin(users, eq(articles.authorId, users.id))
    .leftJoin(profileUsers, and(eq(articles.profileUserId, profileUsers.id), isNull(profileUsers.deletedAt)))
    .leftJoin(issues, eq(articles.issueId, issues.id))
    .leftJoin(rightsGrants, signedGrantFor(articles.id))
    .where(and(eq(articles.slug, slug), isNull(articles.deletedAt)))
    .limit(1);

  const row = rows[0];
  if (!row) throw notFound("Yazı bulunamadı.");
  if (row.status === "withdrawn") throw gone("Bu yazı geri çekildi.");
  if (row.status !== "published") throw notFound("Yazı bulunamadı.");
  // The same answer a missing article gives, so nothing is confirmed to exist
  if (row.issueAdminOnly) throw notFound("Yazı bulunamadı.");

  const reader = (await startPagesFor([row.id])).get(row.id) ?? null;

  return {
    title: row.title,
    slug: row.slug,
    summary: row.summary,
    // The page of the issue the article starts on, when readers can open it (D-401)
    reader,
    issueTitle: row.issueTitle,
    html: await renderMarkdown(row.bodyMarkdown),
    // Empty string when the author gave no sources (D-380)
    referencesHtml: await renderMarkdown(row.referencesMarkdown),
    category: row.category,
    publishedAt: row.publishedAt,
    updatedAt: row.updatedAt,
    issueNumber: row.issueNumber,
    authorHref: bylineHref(row.profileUsername),
    author: row.displayName
      ? publicAuthor({
          penName: row.penName,
          displayName: row.displayName,
          penNameSlug: row.penNameSlug,
          bio: row.bio,
          socialLinks: row.socialLinks,
          bylineChoice: row.bylineChoice,
        })
      : null,
  };
}

export async function getPublicAuthor(penNameSlug: string) {
  const rows = await db
    .select({
      penName: users.penName,
      displayName: users.displayName,
      penNameSlug: users.penNameSlug,
      bio: users.bio,
      socialLinks: users.socialLinks,
      id: users.id,
    })
    .from(users)
    .where(
      and(
        eq(users.penNameSlug, penNameSlug),
        isNull(users.deletedAt),
        // A banned or anonymised account has no public page (D-255)
        eq(users.isBanned, false),
        isNull(users.anonymizedAt),
      ),
    )
    .limit(1);

  const row = rows[0];
  if (!row) throw notFound("Yazar bulunamadı.");

  const published = await db
    .select({
      title: articles.title,
      slug: articles.slug,
      publishedAt: articles.publishedAt,
      issueNumber: issues.number,
    })
    .from(articles)
    .leftJoin(issues, eq(articles.issueId, issues.id))
    .where(
      and(
        eq(articles.authorId, row.id),
        eq(articles.status, "published"),
        isNull(articles.deletedAt),
        outsideAdminOnlyIssue,
      ),
    )
    .orderBy(desc(articles.publishedAt));

  // This page is reached by pen-name slug, so the pen name is the byline by
  // construction; there is no single article here whose grant could say
  // otherwise (D-076).
  return { ...publicAuthor({ ...row, bylineChoice: "pen_name" }), articles: published };
}

/**
 * The newest published articles, whatever issue they belong to.
 *
 * The reader's magazine screen leads with this rather than with the issue list,
 * because an article can be published before its issue is.
 */
export async function listRecentArticles(limit = 20, rawFilter: unknown = {}, offset = 0) {
  // A malformed filter (say, a hand-edited URL) reads as no filter, not as an error
  const parsed = articleFilterSchema.safeParse(rawFilter);
  const filter = parsed.success ? parsed.data : {};

  const conditions = [eq(articles.status, "published"), isNull(articles.deletedAt), outsideAdminOnlyIssue];
  if (filter.category) conditions.push(eq(articles.category, filter.category));
  if (filter.query) {
    const pattern = containsPattern(filter.query);
    // The words a reader remembers: the title, the text, the area or the pen name (D-401)
    conditions.push(
      or(
        ilike(articles.title, pattern),
        ilike(articles.summary, pattern),
        ilike(articles.bodyMarkdown, pattern),
        ilike(articles.category, pattern),
        ilike(users.penName, pattern),
      )!,
    );
  }

  const rows = await db
    .select({
      id: articles.id,
      title: articles.title,
      slug: articles.slug,
      summary: articles.summary,
      category: articles.category,
      publishedAt: articles.publishedAt,
      issueNumber: issues.number,
      penName: users.penName,
      displayName: users.displayName,
      authorSlug: users.penNameSlug,
      bylineChoice: rightsGrants.bylineChoice,
      profileUsername: profileUsers.username,
    })
    .from(articles)
    .leftJoin(users, eq(articles.authorId, users.id))
    .leftJoin(profileUsers, and(eq(articles.profileUserId, profileUsers.id), isNull(profileUsers.deletedAt)))
    .leftJoin(issues, eq(articles.issueId, issues.id))
    .leftJoin(rightsGrants, signedGrantFor(articles.id))
    .where(and(...conditions))
    // A whole issue is published at one moment: the id keeps ties in one order,
    // so the app's next page neither repeats nor skips an article
    .orderBy(desc(articles.publishedAt), desc(articles.id))
    .limit(limit)
    .offset(offset);

  const starts = await startPagesFor(rows.map((row) => row.id));

  // The byline is resolved here, so `display_name` never leaves this module
  return rows.map(({ id, penName, displayName, bylineChoice, profileUsername, ...rest }) => ({
    ...rest,
    readerHref: starts.get(id)?.href ?? null,
    authorHref: bylineHref(profileUsername),
    authorName: displayName
      ? publicByline({ penName, displayName, bylineChoice })
      : null,
  }));
}

/**
 * A published article at random, for "Rastgele Oku" (D-401), sent to the page
 * of the magazine it starts on, or to its web page when no page carries it.
 * `exclude` holds the slugs this reader was just given; they are skipped while
 * anything else is left, so a second press does not repeat the first.
 */
export async function pickRandomArticle(
  exclude: readonly string[] = [],
  random: () => number = Math.random,
): Promise<{ slug: string; href: string } | null> {
  const published = await db
    .select({ id: articles.id, slug: articles.slug })
    .from(articles)
    .leftJoin(issues, eq(articles.issueId, issues.id))
    .where(and(eq(articles.status, "published"), isNull(articles.deletedAt), outsideAdminOnlyIssue));
  // Only articles a magazine page carries: the button opens the reader (D-402)
  const starts = await startPagesFor(published.map((row) => row.id));
  const rows = published.filter((row) => starts.has(row.id));
  if (rows.length === 0) return null;

  const skipped = new Set(exclude);
  const fresh = rows.filter((row) => !skipped.has(row.slug));
  // Everything was seen: start over, but still not the very last one
  const last = exclude[exclude.length - 1];
  const pool = fresh.length > 0 ? fresh : rows.length > 1 ? rows.filter((row) => row.slug !== last) : rows;
  const chosen = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))]!;

  return { slug: chosen.slug, href: starts.get(chosen.id)!.href };
}

/** The published articles of one issue, in the order their pages run: the front page's picks from the newest issue (D-401). */
export async function listIssueArticleSelection(issueNumber: number, limit = 6) {
  const rows = await db
    .select({
      id: articles.id,
      title: articles.title,
      slug: articles.slug,
      category: articles.category,
      orderInIssue: articles.orderInIssue,
      penName: users.penName,
      displayName: users.displayName,
      bylineChoice: rightsGrants.bylineChoice,
    })
    .from(articles)
    .innerJoin(issues, eq(articles.issueId, issues.id))
    .leftJoin(users, eq(articles.authorId, users.id))
    .leftJoin(rightsGrants, signedGrantFor(articles.id))
    .where(
      and(
        eq(issues.number, issueNumber),
        eq(issues.status, "published"),
        eq(issues.adminOnly, false),
        isNull(issues.deletedAt),
        eq(articles.status, "published"),
        isNull(articles.deletedAt),
      ),
    );

  const starts = await startPagesFor(rows.map((row) => row.id));
  const positions = await pagePositions([...starts.values()].map((start) => start.pageId));
  const rank = (row: (typeof rows)[number]) => {
    const start = starts.get(row.id);
    return start ? (positions.get(start.pageId) ?? 0) : 10_000 + (row.orderInIssue ?? 0);
  };

  return rows
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, limit)
    .map(({ id, penName, displayName, bylineChoice, orderInIssue: _order, ...rest }) => ({
      ...rest,
      readerHref: starts.get(id)?.href ?? null,
      authorName: displayName ? publicByline({ penName, displayName, bylineChoice }) : null,
    }));
}

async function pagePositions(pageIds: string[]): Promise<Map<string, number>> {
  if (pageIds.length === 0) return new Map();
  const rows = await db
    .select({ id: issuePages.id, position: issuePages.position })
    .from(issuePages)
    .where(inArray(issuePages.id, pageIds));
  return new Map(rows.map((row) => [row.id, row.position]));
}

/** The newest published articles for the RSS feed (D-401), each with a short plain-text excerpt. */
export async function listFeedArticles(limit = 30) {
  const rows = await db
    .select({
      title: articles.title,
      slug: articles.slug,
      summary: articles.summary,
      bodyMarkdown: articles.bodyMarkdown,
      category: articles.category,
      publishedAt: articles.publishedAt,
      issueNumber: issues.number,
      penName: users.penName,
      displayName: users.displayName,
      bylineChoice: rightsGrants.bylineChoice,
    })
    .from(articles)
    .leftJoin(users, eq(articles.authorId, users.id))
    .leftJoin(issues, eq(articles.issueId, issues.id))
    .leftJoin(rightsGrants, signedGrantFor(articles.id))
    .where(and(eq(articles.status, "published"), isNull(articles.deletedAt), outsideAdminOnlyIssue))
    .orderBy(desc(articles.publishedAt))
    .limit(limit);

  return rows.map(({ bodyMarkdown, penName, displayName, bylineChoice, ...rest }) => ({
    ...rest,
    excerpt: rest.summary ?? excerptOf(bodyMarkdown),
    authorName: displayName ? publicByline({ penName, displayName, bylineChoice }) : null,
  }));
}

/** About 280 characters of the text, cut at a word. */
export function excerptOf(markdown: string, length = 280): string {
  const text = markdownToPlainText(markdown).replace(/\s+/g, " ").trim();
  if (text.length <= length) return text;
  const cut = text.slice(0, length);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), length - 40)).trimEnd()}…`;
}

/**
 * Every published article's address and dates, for the sitemap (D-257). The
 * same visibility as the reading screen: published, not deleted, not in the
 * admins' working issue.
 */
export async function listSitemapArticles(): Promise<{ slug: string; lastModified: Date | null }[]> {
  const rows = await db
    .select({ slug: articles.slug, publishedAt: articles.publishedAt, updatedAt: articles.updatedAt })
    .from(articles)
    .leftJoin(issues, eq(articles.issueId, issues.id))
    .where(and(eq(articles.status, "published"), isNull(articles.deletedAt), outsideAdminOnlyIssue))
    .orderBy(desc(articles.publishedAt));

  return rows.map((row) => ({ slug: row.slug, lastModified: row.updatedAt ?? row.publishedAt }));
}

/**
 * The writers the about page lists (D-112): anyone with a pen name page and at
 * least one published article. Pen names only — the page is public, and a
 * legal name is never listed (D-076).
 */
export async function listPublicAuthors(): Promise<{ name: string; slug: string }[]> {
  const rows = await db
    .selectDistinct({ name: users.penName, slug: users.penNameSlug })
    .from(users)
    .innerJoin(articles, eq(articles.authorId, users.id))
    .leftJoin(issues, eq(articles.issueId, issues.id))
    .where(
      and(
        isNotNull(users.penName),
        isNotNull(users.penNameSlug),
        isNull(users.deletedAt),
        eq(articles.status, "published"),
        isNull(articles.deletedAt),
        outsideAdminOnlyIssue,
      ),
    )
    .orderBy(asc(users.penName));

  return rows.flatMap((row) => (row.name && row.slug ? [{ name: row.name, slug: row.slug }] : []));
}

export type PublicStaffMember = { name: string; href: string };

/**
 * The about page's writers and editors (D-135), read from the accounts that
 * hold the role rather than from bylines, so someone who has not published yet
 * is listed too. Only names the public site may show are read: the pen name,
 * or else the community handle. Nobody's real name, e-mail or birth date
 * leaves this function. A banned, suspended, deleted or anonymised account, or
 * one with no public name at all, is left out.
 */
export async function listPublicStaff(
  kind: "writer" | "editor" | "illustrator",
): Promise<PublicStaffMember[]> {
  const rows = await db
    .select({
      penName: users.penName,
      penNameSlug: users.penNameSlug,
      username: users.username,
      writerStatus: users.writerStatus,
      editorStatus: users.editorStatus,
    })
    .from(users)
    .where(
      and(
        // A çizer carries a mark, not a role: someone may write and draw at
        // once, and `role` holds a single value (D-151)
        kind === "illustrator" ? eq(users.isIllustrator, true) : eq(users.role, kind),
        eq(users.isBanned, false),
        isNull(users.deletedAt),
        isNull(users.anonymizedAt),
      ),
    );

  const members = rows.flatMap((row): PublicStaffMember[] => {
    // A suspended duty takes the name out of the list that duty feeds
    const suspended =
      kind === "writer"
        ? row.writerStatus === "suspended"
        : kind === "editor"
          ? row.editorStatus === "suspended"
          : row.writerStatus === "suspended" || row.editorStatus === "suspended";
    if (suspended) return [];
    const href = profileHref(row);
    if (!href) return [];
    return [{ name: row.penName && row.penNameSlug ? row.penName : `@${row.username}`, href }];
  });

  return members.sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

/**
 * The id behind a published article's slug, for the member actions a slug
 * page offers (bookmark, comments). The public read model has no id on
 * purpose; this returns one only for an article anyone may read (D-406).
 */
export async function publishedArticleIdBySlug(slug: string): Promise<string | null> {
  if (!/^[a-z0-9-]{1,200}$/.test(slug)) return null;
  const rows = await db
    .select({ id: articles.id })
    .from(articles)
    .leftJoin(issues, eq(articles.issueId, issues.id))
    .where(and(eq(articles.slug, slug), eq(articles.status, "published"), isNull(articles.deletedAt), outsideAdminOnlyIssue))
    .limit(1);
  return rows[0]?.id ?? null;
}
