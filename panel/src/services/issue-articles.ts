import "server-only";
import { and, asc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { articles, issuePages, issues } from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { canAccessAdminPanel, type Actor } from "@/lib/auth/rbac";
import { badRequest, conflict, forbidden, isAppError, notFound } from "@/lib/errors";
import { markdownToPlainText } from "@/lib/markdown";
import { refreshPublicPages } from "@/lib/revalidate";
import { dailySlots, isCalendarDay, matchPagesToArticles, turkeyDay, turkeyMidnight } from "@/lib/issue-article-links";
import { transitionArticle } from "./articles";
import type { RequestMeta } from "./auth";

/**
 * An issue's articles on the web (D-401): each article is tied to the page of
 * the issue it starts on, the designed page gets the article's words as its
 * text layer, and the articles waiting for publication go out at once or one a
 * day. Admins only, and only for a published issue: the articles of an issue
 * readers cannot open yet are not put out ahead of it.
 *
 * Every status change goes through `transitionArticle`, so the publishing
 * guards stay exactly where they are; an article they stop is reported with
 * the guard's own words and left as it was.
 */

export type LinkReport = {
  linked: number;
  transcripts: number;
  unmatched: string[];
  ambiguous: string[];
};

export type PublishReport = {
  done: { title: string; day?: string }[];
  refused: { title: string; reason: string }[];
};

async function publishedIssue(actor: Actor, issueId: string) {
  if (!canAccessAdminPanel(actor)) throw forbidden("Bu işlem yalnızca yöneticilere açık.");
  const [issue] = await db
    .select({ id: issues.id, number: issues.number, status: issues.status, adminOnly: issues.adminOnly })
    .from(issues)
    .where(and(eq(issues.id, issueId), isNull(issues.deletedAt)))
    .limit(1);
  if (!issue) throw notFound("Sayı bulunamadı.");
  if (issue.status !== "published" || issue.adminOnly) {
    throw conflict("Yazılar yalnızca yayımlanmış bir sayıdan web'e alınır.");
  }
  return issue;
}

/**
 * Points each page that carries an article at it, and gives a designed page
 * with no text layer its article's words. Nothing already set is changed:
 * a page linked by hand and a text layer typed in the panel stay.
 */
export async function linkIssueArticles(actor: Actor, issueId: string, meta: RequestMeta): Promise<LinkReport> {
  await publishedIssue(actor, issueId);

  const [pages, rows] = await Promise.all([
    db
      .select({
        id: issuePages.id,
        position: issuePages.position,
        tocTitle: issuePages.tocTitle,
        articleId: issuePages.articleId,
        transcript: issuePages.transcript,
        imageMediaId: issuePages.imageMediaId,
      })
      .from(issuePages)
      .where(eq(issuePages.issueId, issueId)),
    db
      .select({ id: articles.id, title: articles.title, status: articles.status, bodyMarkdown: articles.bodyMarkdown })
      .from(articles)
      .where(and(eq(articles.issueId, issueId), isNull(articles.deletedAt))),
  ]);

  const match = matchPagesToArticles(pages, rows);
  const articleById = new Map(rows.map((row) => [row.id, row]));
  const linkFor = new Map(match.links.map((link) => [link.pageId, link.articleId]));

  let transcripts = 0;
  await db.transaction(async (tx) => {
    for (const page of pages) {
      const articleId = page.articleId ?? linkFor.get(page.id) ?? null;
      const article = articleId ? articleById.get(articleId) : undefined;
      const patch: { articleId?: string; transcript?: string } = {};
      if (!page.articleId && articleId) patch.articleId = articleId;
      // Only a designed page reads its words from a picture; a template page shows its own text
      if (article && page.imageMediaId && !page.transcript?.trim()) {
        const words = markdownToPlainText(article.bodyMarkdown);
        if (words) {
          patch.transcript = `${article.title}\n\n${words}`;
          transcripts += 1;
        }
      }
      if (Object.keys(patch).length > 0) {
        await tx.update(issuePages).set(patch).where(eq(issuePages.id, page.id));
      }
    }
    await writeAudit(
      {
        actorId: actor.id,
        action: "issue.articles_linked",
        entityType: "issues",
        entityId: issueId,
        after: { linked: match.links.length, transcripts },
        ip: meta.ip,
      },
      tx,
    );
  });

  refreshPublicPages();
  return {
    linked: match.links.length,
    transcripts,
    unmatched: match.unmatched.map((row) => row.title),
    ambiguous: match.ambiguous,
  };
}

/** The issue's articles waiting for publication, in the order their pages run; one without a page comes last. */
async function waitingArticles(issueId: string) {
  const [rows, starts] = await Promise.all([
    db
      .select({ id: articles.id, title: articles.title, orderInIssue: articles.orderInIssue })
      .from(articles)
      .where(and(eq(articles.issueId, issueId), eq(articles.status, "ready_for_publishing"), isNull(articles.deletedAt))),
    db
      .select({ articleId: issuePages.articleId, position: issuePages.position })
      .from(issuePages)
      .where(and(eq(issuePages.issueId, issueId), isNotNull(issuePages.articleId))),
  ]);
  const firstPage = new Map<string, number>();
  for (const start of starts) {
    const known = firstPage.get(start.articleId!);
    if (known === undefined || start.position < known) firstPage.set(start.articleId!, start.position);
  }
  const rank = (row: (typeof rows)[number]) => firstPage.get(row.id) ?? 10_000 + (row.orderInIssue ?? 0);
  return rows.sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title, "tr"));
}

function refusal(title: string, error: unknown): { title: string; reason: string } {
  if (isAppError(error)) return { title, reason: error.message };
  throw error;
}

/** Publishes every article of the issue that is ready, now, each through the guarded transition. */
export async function publishIssueArticlesNow(actor: Actor, issueId: string, meta: RequestMeta): Promise<PublishReport> {
  await linkIssueArticles(actor, issueId, meta);
  const report: PublishReport = { done: [], refused: [] };
  for (const article of await waitingArticles(issueId)) {
    try {
      await transitionArticle(actor, article.id, "published", meta);
      report.done.push({ title: article.title });
    } catch (error) {
      report.refused.push(refusal(article.title, error));
    }
  }
  return report;
}

/**
 * Times the issue's ready articles one a day from `firstDay` (a Turkish
 * calendar day, today or later), in page order. A day that already has an
 * article timed, from any issue, is stepped over. The daily run publishes
 * each on the morning of its day.
 */
export async function scheduleIssueArticlesDaily(
  actor: Actor,
  issueId: string,
  firstDay: string,
  meta: RequestMeta,
  now: Date = new Date(),
): Promise<PublishReport> {
  if (!isCalendarDay(firstDay)) throw badRequest("Geçerli bir başlangıç günü girin.", { firstDay: ["Gün seçin."] });
  if (firstDay < turkeyDay(now)) throw badRequest("Başlangıç günü bugünden önce olamaz.", { firstDay: ["Bugün ya da sonrası."] });

  await linkIssueArticles(actor, issueId, meta);
  const waiting = await waitingArticles(issueId);

  const timed = await db
    .select({ scheduledAt: articles.scheduledAt })
    .from(articles)
    .where(and(inArray(articles.status, ["scheduled"]), isNull(articles.deletedAt), isNotNull(articles.scheduledAt)))
    .orderBy(asc(articles.scheduledAt));
  const taken = new Set(timed.map((row) => turkeyDay(row.scheduledAt!)));

  const report: PublishReport = { done: [], refused: [] };
  const days = dailySlots(firstDay, waiting.length, taken);
  let next = 0;
  for (const article of waiting) {
    const day = days[next]!;
    try {
      await transitionArticle(actor, article.id, "scheduled", meta, { scheduledAt: turkeyMidnight(day) });
      report.done.push({ title: article.title, day });
      // A refused article does not use up its day; the next one takes it
      next += 1;
    } catch (error) {
      report.refused.push(refusal(article.title, error));
    }
  }
  return report;
}
