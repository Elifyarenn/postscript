import "server-only";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { articles, issues, users, writerAreas } from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { canAccessAdminPanel, type Actor } from "@/lib/auth/rbac";
import { badRequest, forbidden, notFound } from "@/lib/errors";
import { refreshPublicPages } from "@/lib/revalidate";
import type { RequestMeta } from "./auth";

/**
 * Which member profile shows a published article (D-402). An admin sets,
 * changes or clears it by hand; nothing is matched automatically. It is not
 * the author: the byline's name keeps coming from `author_id`; the profile
 * only decides where that name links (D-405). An article with no profile
 * publishes as before, its byline unlinked.
 */

export type ProfileArticle = {
  title: string;
  slug: string;
  summary: string | null;
  category: string | null;
  issueNumber: number;
  issueTitle: string;
  publishedAt: Date | null;
};

/** The handle of the profile an article is shown on, or null. */
export async function articleProfileOf(articleId: string): Promise<string | null> {
  const [row] = await db
    .select({ username: users.username })
    .from(articles)
    .innerJoin(users, eq(users.id, articles.profileUserId))
    .where(eq(articles.id, articleId))
    .limit(1);
  return row?.username ?? null;
}

/** Sets the profile by the member's handle; an empty handle clears it. */
export async function assignArticleProfile(
  actor: Actor,
  articleId: string,
  rawUsername: string | null,
  meta: RequestMeta,
): Promise<{ username: string | null }> {
  if (!canAccessAdminPanel(actor)) throw forbidden("Bu işlem yalnızca yöneticilere açık.");

  const [article] = await db
    .select({ id: articles.id, profileUserId: articles.profileUserId })
    .from(articles)
    .where(and(eq(articles.id, articleId), isNull(articles.deletedAt)))
    .limit(1);
  if (!article) throw notFound("Makale bulunamadı.");

  const handle = rawUsername?.trim().replace(/^@/, "") ?? "";
  let target: { id: string; username: string | null } | null = null;
  if (handle) {
    const [row] = await db
      .select({ id: users.id, username: users.username })
      .from(users)
      .where(and(sql`lower(${users.username}) = lower(${handle})`, isNull(users.deletedAt)))
      .limit(1);
    if (!row) throw badRequest("Bu kullanıcı adıyla bir üye yok.", { username: ["Kullanıcı adını kontrol edin."] });
    target = row;
  }

  const nextId = target?.id ?? null;
  if (nextId === article.profileUserId) return { username: target?.username ?? null };

  await db.transaction(async (tx) => {
    await tx.update(articles).set({ profileUserId: nextId }).where(eq(articles.id, articleId));
    await writeAudit(
      {
        actorId: actor.id,
        action: nextId ? "article.profile_assigned" : "article.profile_cleared",
        entityType: "articles",
        entityId: articleId,
        before: { profileUserId: article.profileUserId },
        after: { profileUserId: nextId },
        ip: meta.ip,
      },
      tx,
    );
  });
  // The byline on the article's public pages links to the profile (D-405)
  refreshPublicPages();
  return { username: target?.username ?? null };
}

const PROFILE_ARTICLE_FIELDS = {
  title: articles.title,
  slug: articles.slug,
  summary: articles.summary,
  category: articles.category,
  issueNumber: issues.number,
  issueTitle: issues.title,
  publishedAt: articles.publishedAt,
};

/** Only what readers can open: published, in a published issue that is not a sample. */
const readable = and(
  eq(articles.status, "published"),
  isNull(articles.deletedAt),
  isNull(issues.deletedAt),
  eq(issues.status, "published"),
  eq(issues.adminOnly, false),
);

/** Published articles assigned to a member's profile, newest first (the "Dergi Yazıları" tab, D-405). */
export async function listProfileArticles(username: string): Promise<ProfileArticle[]> {
  return db
    .select(PROFILE_ARTICLE_FIELDS)
    .from(articles)
    .innerJoin(users, eq(users.id, articles.profileUserId))
    .innerJoin(issues, eq(issues.id, articles.issueId))
    .where(and(eq(users.username, username), readable))
    .orderBy(desc(articles.publishedAt))
    .limit(100);
}

/** Whether any readable article is assigned to this member's profile (D-407). */
export async function hasProfileArticles(username: string): Promise<boolean> {
  const [row] = await db
    .select({ id: articles.id })
    .from(articles)
    .innerJoin(users, eq(users.id, articles.profileUserId))
    .innerJoin(issues, eq(issues.id, articles.issueId))
    .where(and(eq(users.username, username), readable))
    .limit(1);
  return Boolean(row);
}

/**
 * Whether a community is a category's: its name is one of the writing areas
 * articles are filed under. Matched by name, as the categories and their
 * communities were made, so nothing is stored twice.
 */
export async function isCategoryCommunity(name: string): Promise<boolean> {
  const [row] = await db.select({ id: writerAreas.id }).from(writerAreas).where(eq(writerAreas.name, name)).limit(1);
  return Boolean(row);
}

/** Published articles of a category, newest first (a category community's "Dergi Yazıları" tab, D-405). */
export async function listCategoryArticles(category: string): Promise<ProfileArticle[]> {
  return db
    .select(PROFILE_ARTICLE_FIELDS)
    .from(articles)
    .innerJoin(issues, eq(issues.id, articles.issueId))
    .where(and(eq(articles.category, category), readable))
    .orderBy(desc(articles.publishedAt))
    .limit(100);
}
