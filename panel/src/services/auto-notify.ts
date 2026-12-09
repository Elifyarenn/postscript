/**
 * Automatic notifications that the events themselves did not send yet (D-411).
 *
 * Every function is called after its event has been written and never throws
 * into the caller: a failed notification must not undo a published issue or
 * a posted comment. Fan-outs go through `notifyMany`, which writes the inbox
 * rows and the pushes in bulk; the app each one reaches follows from its kind
 * (`categoryForKind`), so reader events reach PostScript and panel work
 * reaches PostScript Team, never both.
 */
import "server-only";
import { and, eq, inArray, isNotNull, isNull, ne, notInArray, or } from "drizzle-orm";
import { db } from "@/db/client";
import {
  articles,
  editorCategories,
  follows,
  issues,
  topicProposals,
  users,
  writerAreas,
  type Article,
  type ArticleStatus,
} from "@/db/schema";
import { runInBackground } from "@/lib/background";
import { LAST_DAY_REMINDER_MS, formatPeriodMoment, periodState, topicPeriod } from "@/lib/issue-periods";
import { TEST_WRITER_EMAILS } from "@/lib/test-accounts";
import { claimOnce, notify, notifyMany } from "@/services/notifications";

async function guarded(name: string, task: () => Promise<unknown>): Promise<void> {
  try {
    await task();
  } catch (error) {
    const reason = (error instanceof Error ? error.message : String(error)).split("\n")[0];
    console.error(`Notification ${name} failed: ${reason?.slice(0, 200)}`);
  }
}

/** Members who may receive anything: verified, not banned, not deleted. */
const reachable = () =>
  and(isNull(users.deletedAt), isNull(users.anonymizedAt), eq(users.isBanned, false), isNotNull(users.emailVerifiedAt));

async function followersOf(userId: string): Promise<string[]> {
  const rows = await db
    .select({ id: follows.followerId })
    .from(follows)
    .innerJoin(users, eq(follows.followerId, users.id))
    .where(and(eq(follows.followeeId, userId), reachable()));
  return rows.map((row) => row.id);
}

/* ------------------------------------------------------------------ */
/* PostScript (reader app)                                             */
/* ------------------------------------------------------------------ */

/** A new top-level post reaches the author's followers, after the response. */
export async function notifyFollowersOfPost(authorId: string, username: string, postId: string): Promise<void> {
  await runInBackground(() =>
    guarded("post", async () => {
      const followers = (await followersOf(authorId)).filter((id) => id !== authorId);
      await notifyMany(followers, {
        kind: "social.post",
        title: `@${username} yeni bir gönderi paylaştı.`,
        href: `/social/posts/${postId}`,
        dedupe: `post:${postId}`,
      });
    }),
  );
}

/** A comment under a magazine article reaches the member the article is shown under (D-402). */
export async function notifyArticleComment(articleId: string, commenterId: string): Promise<void> {
  await guarded("article-comment", async () => {
    const [commenter] = await db
      .select({ penName: users.penName, username: users.username, displayName: users.displayName })
      .from(users)
      .where(eq(users.id, commenterId))
      .limit(1);
    const commenterName = commenter?.penName ?? (commenter?.username ? `@${commenter.username}` : (commenter?.displayName ?? "Bir üye"));
    const [article] = await db
      .select({ slug: articles.slug, title: articles.title, profileUserId: articles.profileUserId, authorId: articles.authorId })
      .from(articles)
      .where(eq(articles.id, articleId))
      .limit(1);
    const owner = article?.profileUserId ?? article?.authorId;
    if (!article || !owner || owner === commenterId) return;
    await notify({
      userId: owner,
      kind: "social.comment",
      title: `${commenterName} yazınıza yorum yaptı: ${article.title}`,
      href: `/magazine/articles/${article.slug}`,
    });
  });
}

/** A published issue reaches every member once, whatever is clicked twice. */
export async function notifyIssuePublished(issueId: string): Promise<void> {
  await runInBackground(() =>
    guarded("issue", async () => {
      const [issue] = await db.select().from(issues).where(eq(issues.id, issueId)).limit(1);
      if (!issue || issue.status !== "published" || issue.adminOnly) return;
      const members = await db.select({ id: users.id }).from(users).where(reachable());
      await notifyMany(
        members.map((member) => member.id),
        {
          kind: "magazine.issue_published",
          title: `Sayı ${issue.number} yayında: ${issue.title}`,
          href: `/magazine/issues/${issue.number}`,
          dedupe: `issue:${issue.id}`,
        },
      );
    }),
  );
}

/** A published magazine article reaches the followers of the profile it is shown under. */
export async function notifyArticlePublished(article: Pick<Article, "id" | "slug" | "title" | "profileUserId">): Promise<void> {
  if (!article.profileUserId) return;
  const profileId = article.profileUserId;
  await runInBackground(() =>
    guarded("article", async () => {
      const [owner] = await db
        .select({ username: users.username, displayName: users.displayName })
        .from(users)
        .where(eq(users.id, profileId))
        .limit(1);
      const followers = (await followersOf(profileId)).filter((id) => id !== profileId);
      await notifyMany(followers, {
        kind: "magazine.article_published",
        title: `${owner?.displayName ?? "Takip ettiğin bir yazar"} yeni bir dergi yazısı yayımladı: ${article.title}`,
        href: `/magazine/articles/${article.slug}`,
        dedupe: `article:${article.id}`,
      });
    }),
  );
}

/* ------------------------------------------------------------------ */
/* PostScript Team                                                     */
/* ------------------------------------------------------------------ */

/** The roles an announcement audience covers, as the mandatory mail reads them. */
function audienceRoles(audience: string): ("writer" | "editor" | "admin")[] {
  if (audience === "editors") return ["editor", "admin"];
  if (audience === "writers") return ["writer"];
  return ["writer", "editor", "admin"];
}

export async function notifyAnnouncementPublished(announcement: { id: string; title: string; audience: string }): Promise<void> {
  await guarded("announcement", async () => {
    const rows = await db
      .select({ id: users.id })
      .from(users)
      .where(and(reachable(), inArray(users.role, audienceRoles(announcement.audience))));
    await notifyMany(
      rows.map((row) => row.id),
      {
        kind: "announcement.published",
        title: `Yeni duyuru: ${announcement.title}`,
        href: "/writer/announcements",
        dedupe: `announcement:${announcement.id}`,
      },
    );
  });
}

/** A new contract version starts its signing period for every writer and çizer. */
export async function notifyAgreementPublished(version: { id: string; version: number }): Promise<void> {
  await guarded("agreement", async () => {
    const rows = await db
      .select({ id: users.id })
      .from(users)
      .where(and(reachable(), or(eq(users.role, "writer"), eq(users.role, "editor"), eq(users.isIllustrator, true))));
    await notifyMany(
      rows.map((row) => row.id),
      {
        kind: "contract.new_version",
        title: `Sözleşmenin yeni sürümü (v${version.version}) yayımlandı`,
        href: "/writer/agreement",
        dedupe: `agreement:${version.id}`,
      },
    );
  });
}

const AUTHOR_STATUS_TITLES: Partial<Record<ArticleStatus, string>> = {
  revision_requested: "Yazınız için revizyon istendi",
  ready_for_publishing: "Yazınız kabul edildi",
  accepted: "Yazınız kabul edildi",
  scheduled: "Yazınız yayına planlandı",
  published: "Yazınız yayımlandı",
  withdrawn: "Yazınız yayından kaldırıldı",
};

/** The writer's bell for the steps they are e-mailed about, the rejection included. */
export async function notifyAuthorOfStatusChange(
  article: Pick<Article, "id" | "title" | "authorId">,
  status: ArticleStatus,
  actorId: string | null,
  rejected: boolean,
): Promise<void> {
  if (!article.authorId || article.authorId === actorId) return;
  const heading = rejected ? "Yazınız kabul edilmedi" : AUTHOR_STATUS_TITLES[status];
  if (!heading) return;
  const authorId = article.authorId;
  await guarded("author-status", () =>
    notify({
      userId: authorId,
      kind: rejected ? "article.rejected" : `article.status_${status}`,
      title: `${heading}: ${article.title}`,
      href: `/writer/articles/${article.id}`,
    }),
  );
}

/** A submission or a revised resubmission reaches the editors of its category. */
export async function notifyEditorsOfSubmission(article: Pick<Article, "id" | "title" | "category" | "authorId" | "reviewEditorId">, resubmitted: boolean): Promise<void> {
  await guarded("submission", async () => {
    const holders = article.category
      ? await db
          .select({ id: editorCategories.editorId })
          .from(editorCategories)
          .innerJoin(writerAreas, eq(editorCategories.areaId, writerAreas.id))
          .innerJoin(users, eq(editorCategories.editorId, users.id))
          .where(and(eq(writerAreas.name, article.category), reachable(), inArray(users.role, ["editor", "admin"])))
      : [];
    const recipients = [...holders.map((row) => row.id), ...(article.reviewEditorId ? [article.reviewEditorId] : [])].filter(
      (id) => id !== article.authorId,
    );
    await notifyMany(recipients, {
      kind: resubmitted ? "article.resubmitted" : "article.submitted",
      title: `${resubmitted ? "Revize edilen yazı yeniden gönderildi" : "Yeni yazı teslim edildi"}: ${article.title}`,
      href: `/editor/articles/${article.id}`,
    });
  });
}

/** An editor's note on an article is a message to its writer. */
export async function notifyAuthorOfEditorNote(articleId: string, editorId: string): Promise<void> {
  await guarded("editor-note", async () => {
    const [article] = await db
      .select({ id: articles.id, title: articles.title, authorId: articles.authorId })
      .from(articles)
      .where(eq(articles.id, articleId))
      .limit(1);
    if (!article?.authorId || article.authorId === editorId) return;
    await notify({
      userId: article.authorId,
      kind: "article.comment",
      title: `Yazınıza editör notu eklendi: ${article.title}`,
      href: `/writer/articles/${article.id}`,
    });
  });
}

/**
 * The last 24 hours of a topic window: only the active writers who have not
 * proposed a topic for the issue yet. The delivery window's last day already
 * reaches only those with nothing handed in (D-336).
 */
export async function remindTopicLastDay(now: Date = new Date()): Promise<number> {
  const open = await db
    .select()
    .from(issues)
    .where(and(isNull(issues.deletedAt), eq(issues.adminOnly, false), isNotNull(issues.topicClosesAt)));
  let sent = 0;
  for (const issue of open) {
    if (periodState(topicPeriod(issue), now) !== "open") continue;
    if (issue.topicClosesAt!.getTime() - now.getTime() > LAST_DAY_REMINDER_MS) continue;
    const writers = await db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          reachable(),
          eq(users.writerStatus, "active"),
          ne(users.role, "user"),
          ne(users.role, "admin"),
          notInArray(users.email, [...TEST_WRITER_EMAILS]),
        ),
      );
    const proposed = await db
      .select({ authorId: topicProposals.authorId })
      .from(topicProposals)
      .where(and(eq(topicProposals.issueId, issue.id), isNull(topicProposals.deletedAt)));
    const done = new Set(proposed.map((row) => row.authorId));
    const waiting = writers.map((row) => row.id).filter((id) => !done.has(id));
    const delivered = await notifyMany(waiting, {
      kind: "issue.topic_last_day",
      title: `Sayı ${issue.number}: konu belirlemede son gün`,
      body: `Son gün: ${formatPeriodMoment(issue.topicClosesAt!)}`,
      href: "/writer/topics",
      dedupe: `topic_last_day:${issue.id}:${issue.topicClosesAt!.getTime()}`,
    });
    sent += delivered.length;
  }
  return sent;
}

/* ------------------------------------------------------------------ */
/* Server-side tick                                                    */
/* ------------------------------------------------------------------ */

let lastTick = 0;
const TICK_EVERY_MS = 60_000;

/**
 * Due broadcasts and reminders, run from the cron routes and, at most once a
 * minute per server instance, after app requests. The Hobby cron runs once a
 * day; this is what sends a planned notification close to its minute while
 * both apps are closed on every phone. The claim rows make overlapping runs
 * harmless.
 */
export async function runNotificationTick(now: Date = new Date()): Promise<{ campaigns: number; topicReminders: number }> {
  const { dispatchDueCampaigns } = await import("@/services/push-campaigns");
  const { announceOpenedIssueWindows } = await import("@/services/issue-mail");
  const campaigns = await dispatchDueCampaigns(now);
  const topicReminders = await remindTopicLastDay(now);
  await announceOpenedIssueWindows();
  return { campaigns, topicReminders };
}

export async function maybeRunNotificationTick(): Promise<void> {
  // Tests drive the tick themselves; a request must not send reminders behind their back
  if (process.env.VITEST) return;
  const now = Date.now();
  if (now - lastTick < TICK_EVERY_MS) return;
  lastTick = now;
  await runInBackground(async () => void (await runNotificationTick(new Date(now))));
}

// Keys of claimed reminders are `notification_dedupe` rows; exported for tests
export { claimOnce };
