/**
 * Member posts (D-090): posting, replies, likes, reposts, saving, and the
 * timelines built from them.
 *
 * A post is user content: it is masked against the blacklist, it leaves a
 * 5651 traffic record in the same transaction (D-088), and it can be reported.
 * Blocks (D-089) cut both ways here too: neither side sees, answers, likes or
 * reposts the other's posts.
 */
import { afterCursor, compareEntries, cursorOrder, encodeCursor, type PageCursor } from "@/lib/page-cursor";
import "server-only";
import { cache } from "react";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db } from "@/db/client";
import {
  bookmarks,
  communities,
  follows,
  postLikes,
  postReposts,
  posts,
  userBlocks,
  users,
  type Role,
} from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { canModerateCommunity, type Actor } from "@/lib/auth/rbac";
import { badRequest, forbidden, notFound, rateLimited } from "@/lib/errors";
import { maskBannedWords } from "@/lib/moderation";
import { containsPattern } from "@/lib/search";
import { extractMentions, MAX_POST_LENGTH } from "@/lib/post-text";
import { mergeTimeline, rankExplorePosts, rankSuggestions } from "@/lib/ranking";
import { recordTraffic, trafficCutoff } from "@/lib/traffic";
import { activeBannedWords, assertMayPost } from "./community";
import { assertCanPostInCommunity } from "./communities";
import { notifyFollowersOfPost } from "@/services/auto-notify";
import { notify } from "./notifications";
import {
  getProfile,
  isBlockedEitherWay,
  mediaUrl,
  requireMember,
  type MemberListItem,
} from "./social";
import type { RequestMeta } from "./auth";

// 250 characters since D-294; the composer counts against the same number
export { MAX_POST_LENGTH } from "@/lib/post-text";

/** A burst guard, not a quota: nobody types five posts a minute by hand. */
export const POSTS_PER_MINUTE = 5;

const EXPLORE_WINDOW_DAYS = 30;

export const postSchema = z.strictObject({
  body: z
    .string()
    .trim()
    .min(1, "Gönderi boş olamaz.")
    .max(MAX_POST_LENGTH, `Gönderi en çok ${MAX_POST_LENGTH} karakter olabilir.`),
  replyToId: z.uuid().optional().nullable(),
  communityId: z.uuid().optional().nullable(),
});

/** Whoever the community names, with the picture they uploaded (D-208). */
export type PostAuthor = { username: string; role: Role; isMainEditor: boolean; avatarUrl: string | null };

export type PostView = {
  id: string;
  body: string;
  createdAt: Date;
  author: PostAuthor;
  /** The answered post; its author is null when that post is no longer visible. */
  replyTo: { id: string; author: PostAuthor | null } | null;
  /** The community it was shared in (D-093). */
  community: { slug: string; name: string } | null;
  likeCount: number;
  replyCount: number;
  repostCount: number;
  viewerLiked: boolean;
  viewerReposted: boolean;
  viewerBookmarked: boolean;
  isOwn: boolean;
  /** Set when the post reached this list through someone's repost. */
  repostedBy: PostAuthor | null;
};

type Entry = { postId: string; at: Date; repostedBy: PostAuthor | null };

/** An author the community may still see: not deleted, not banned, with a handle. */
const visibleAuthor = [isNull(users.deletedAt), eq(users.isBanned, false), isNotNull(users.username)];

/**
 * Everyone on the other side of a block, whichever side placed it. Memoised
 * per request like the follow list below: the feed and the suggestions beside
 * it both need them (D-172).
 */
const blockedIdsFor = cache(async (viewerId: string): Promise<string[]> => {
  const rows = await db
    .select({ blockerId: userBlocks.blockerId, blockedId: userBlocks.blockedId })
    .from(userBlocks)
    .where(or(eq(userBlocks.blockerId, viewerId), eq(userBlocks.blockedId, viewerId)));
  return rows.map((row) => (row.blockerId === viewerId ? row.blockedId : row.blockerId));
});

/** The members this one follows. */
const followedIdsFor = cache(async (followerId: string): Promise<string[]> => {
  const rows = await db
    .select({ id: follows.followeeId })
    .from(follows)
    .where(eq(follows.followerId, followerId));
  return rows.map((row) => row.id);
});

function countMap(rows: { postId: string | null; value: number }[]): Map<string, number> {
  return new Map(
    rows.filter((row): row is { postId: string; value: number } => row.postId !== null)
      .map((row) => [row.postId, row.value]),
  );
}

/**
 * Turns timeline entries into what the screen shows, in the entries' order.
 * Anything no longer visible to the viewer (deleted, a banned or blocked
 * author) silently drops out.
 */
async function hydrate(
  viewerId: string,
  entries: readonly Entry[],
  blocked: readonly string[],
): Promise<PostView[]> {
  const ids = [...new Set(entries.map((entry) => entry.postId))];
  if (ids.length === 0) return [];

  const notBlocked: SQL[] = blocked.length > 0 ? [notInArray(posts.authorId, [...blocked])] : [];

  const rows = await db
    .select({
      id: posts.id,
      body: posts.body,
      createdAt: posts.createdAt,
      authorId: posts.authorId,
      replyToId: posts.replyToId,
      communityId: posts.communityId,
      communitySlug: communities.slug,
      communityName: communities.name,
      username: users.username,
      role: users.role, isMainEditor: users.isMainEditor,
      avatarMediaId: users.avatarMediaId,
    })
    .from(posts)
    .innerJoin(users, eq(posts.authorId, users.id))
    .leftJoin(communities, eq(posts.communityId, communities.id))
    .where(and(inArray(posts.id, ids), isNull(posts.deletedAt), ...visibleAuthor, ...notBlocked));

  if (rows.length === 0) return [];

  const visibleIds = rows.map((row) => row.id);
  const parentIds = [
    ...new Set(rows.map((row) => row.replyToId).filter((id): id is string => id !== null)),
  ];

  const [likes, replies, reposts, liked, reposted, saved, parents] = await Promise.all([
    db
      .select({ postId: postLikes.postId, value: count() })
      .from(postLikes)
      .where(inArray(postLikes.postId, visibleIds))
      .groupBy(postLikes.postId),
    db
      .select({ postId: posts.replyToId, value: count() })
      .from(posts)
      .where(and(inArray(posts.replyToId, visibleIds), isNull(posts.deletedAt)))
      .groupBy(posts.replyToId),
    db
      .select({ postId: postReposts.postId, value: count() })
      .from(postReposts)
      .where(inArray(postReposts.postId, visibleIds))
      .groupBy(postReposts.postId),
    db
      .select({ postId: postLikes.postId })
      .from(postLikes)
      .where(and(eq(postLikes.userId, viewerId), inArray(postLikes.postId, visibleIds))),
    db
      .select({ postId: postReposts.postId })
      .from(postReposts)
      .where(and(eq(postReposts.userId, viewerId), inArray(postReposts.postId, visibleIds))),
    db
      .select({ postId: bookmarks.postId })
      .from(bookmarks)
      .where(and(eq(bookmarks.userId, viewerId), inArray(bookmarks.postId, visibleIds))),
    parentIds.length === 0
      ? Promise.resolve([] as { id: string; username: string | null; role: Role; isMainEditor: boolean; avatarMediaId: string | null }[])
      : db
          .select({ id: posts.id, username: users.username, role: users.role, isMainEditor: users.isMainEditor, avatarMediaId: users.avatarMediaId })
          .from(posts)
          .innerJoin(users, eq(posts.authorId, users.id))
          .where(and(inArray(posts.id, parentIds), isNull(posts.deletedAt), ...visibleAuthor, ...notBlocked)),
  ]);

  const byId = new Map(rows.map((row) => [row.id, row]));
  const parentById = new Map(parents.map((parent) => [parent.id, parent]));
  const likeCounts = countMap(likes);
  const replyCounts = countMap(replies);
  const repostCounts = countMap(reposts);
  const likedSet = new Set(liked.map((row) => row.postId));
  const repostedSet = new Set(reposted.map((row) => row.postId));
  const savedSet = new Set(saved.map((row) => row.postId));

  const views: PostView[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    const row = byId.get(entry.postId);
    if (!row || !row.username || seen.has(row.id)) continue;
    seen.add(row.id);

    const parent = row.replyToId ? parentById.get(row.replyToId) : undefined;
    views.push({
      id: row.id,
      body: row.body,
      createdAt: row.createdAt,
      author: { username: row.username, role: row.role, isMainEditor: row.isMainEditor, avatarUrl: mediaUrl(row.avatarMediaId) },
      replyTo: row.replyToId
        ? {
            id: row.replyToId,
            author: parent?.username
              ? { username: parent.username, role: parent.role, isMainEditor: parent.isMainEditor, avatarUrl: mediaUrl(parent.avatarMediaId) }
              : null,
          }
        : null,
      community:
        row.communitySlug && row.communityName
          ? { slug: row.communitySlug, name: row.communityName }
          : null,
      likeCount: likeCounts.get(row.id) ?? 0,
      replyCount: replyCounts.get(row.id) ?? 0,
      repostCount: repostCounts.get(row.id) ?? 0,
      viewerLiked: likedSet.has(row.id),
      viewerReposted: repostedSet.has(row.id),
      viewerBookmarked: savedSet.has(row.id),
      isOwn: row.authorId === viewerId,
      repostedBy: entry.repostedBy,
    });
  }
  return views;
}

/** A post the actor may act on; hidden and blocked posts answer 404 alike. */
async function reachablePost(viewerId: string, postId: string): Promise<{ id: string; authorId: string }> {
  if (!z.uuid().safeParse(postId).success) throw badRequest("Gönderi geçersiz.");

  const rows = await db
    .select({ id: posts.id, authorId: posts.authorId })
    .from(posts)
    .innerJoin(users, eq(posts.authorId, users.id))
    .where(and(eq(posts.id, postId), isNull(posts.deletedAt), ...visibleAuthor))
    .limit(1);

  const row = rows[0];
  if (!row?.authorId) throw notFound("Gönderi bulunamadı.");
  if (row.authorId !== viewerId && (await isBlockedEitherWay(viewerId, row.authorId))) {
    throw notFound("Gönderi bulunamadı.");
  }
  return { id: row.id, authorId: row.authorId };
}

/* ------------------------------------------------------------------ */
/* Writing                                                             */
/* ------------------------------------------------------------------ */

export async function createPost(
  actor: Actor,
  rawInput: unknown,
  meta: RequestMeta,
): Promise<{ id: string }> {
  const me = await requireMember(actor);

  const parsed = postSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw badRequest("Gönderi geçersiz.", z.flattenError(parsed.error).fieldErrors);
  }

  const [recent] = await db
    .select({ value: count() })
    .from(posts)
    .where(and(eq(posts.authorId, me.id), gte(posts.createdAt, new Date(Date.now() - 60_000))));
  if ((recent?.value ?? 0) >= POSTS_PER_MINUTE) {
    throw rateLimited("Çok hızlı paylaşım yapıyorsunuz. Biraz bekleyip yeniden deneyin.");
  }

  let parent: { id: string; authorId: string } | null = null;
  if (parsed.data.replyToId) {
    parent = await reachablePost(me.id, parsed.data.replyToId).catch((error: unknown) => {
      throw error instanceof Error && "status" in error && error.status === 404
        ? notFound("Yanıtlanan gönderi bulunamadı.")
        : error;
    });
  }

  const communityId = parsed.data.communityId ?? null;
  if (communityId) await assertCanPostInCommunity(me.id, communityId);

  const body = maskBannedWords(parsed.data.body, await activeBannedWords());

  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(posts)
      .values({ authorId: me.id, body, replyToId: parent?.id ?? null, communityId })
      .returning({ id: posts.id });

    await recordTraffic(
      {
        userId: me.id,
        action: parent ? "social.reply_created" : "social.post_created",
        entityType: "posts",
        entityId: row!.id,
        ip: meta.ip,
        userAgent: meta.userAgent,
      },
      tx,
    );

    if (parent && parent.authorId !== me.id) {
      await notify(
        {
          userId: parent.authorId,
          kind: "social.reply",
          title: `@${me.username} gönderinize yanıt verdi.`,
          href: `/social/posts/${row!.id}`,
        },
        tx,
      );
    }

    // Everyone the post names, once each (D-294); the replied-to author already heard of it
    for (const userId of await mentionedMembers(me.id, body, parent?.authorId ?? null, tx)) {
      await notify(
        {
          userId,
          kind: "social.mention",
          title: `@${me.username} bir gönderide sizden bahsetti.`,
          href: `/social/posts/${row!.id}`,
        },
        tx,
      );
    }

    return { id: row!.id };
  });
  // A reply reaches the replied-to author above; a new post reaches followers (D-411)
  if (!parent) await notifyFollowersOfPost(me.id, me.username, created.id);
  return created;
}

/**
 * The members a post's "@handles" reach (D-294): existing, not banned or
 * deleted, not the author, and with no block either way. A handle that names
 * nobody is just text. The masked text is read, so a mention cannot smuggle a
 * banned word back in as a handle.
 */
async function mentionedMembers(
  authorId: string,
  body: string,
  alreadyNotified: string | null,
  executor: Parameters<typeof isBlockedEitherWay>[2] = db,
): Promise<string[]> {
  const handles = extractMentions(body);
  if (handles.length === 0) return [];
  const rows = await executor
    .select({ id: users.id })
    .from(users)
    .where(
      and(inArray(users.username, handles), isNull(users.deletedAt), eq(users.isBanned, false), ne(users.id, authorId)),
    );
  const reached: string[] = [];
  for (const row of rows) {
    if (row.id === alreadyNotified) continue;
    if (await isBlockedEitherWay(authorId, row.id, executor)) continue;
    reached.push(row.id);
  }
  return reached;
}

/** The author takes their own post down; it is kept a year, then pruned. */
export async function deleteOwnPost(actor: Actor, postId: string): Promise<void> {
  assertMayPost(actor);
  if (!z.uuid().safeParse(postId).success) throw badRequest("Gönderi geçersiz.");

  const now = new Date();
  const updated = await db
    .update(posts)
    .set({ deletedAt: now, updatedAt: now })
    .where(and(eq(posts.id, postId), eq(posts.authorId, actor.id), isNull(posts.deletedAt)))
    .returning({ id: posts.id });

  if (updated.length === 0) throw notFound("Gönderi bulunamadı.");
}

/* ------------------------------------------------------------------ */
/* Likes, reposts, saves                                               */
/* ------------------------------------------------------------------ */

export async function likePost(actor: Actor, postId: string): Promise<void> {
  const me = await requireMember(actor);
  const post = await reachablePost(me.id, postId);

  const existing = await db
    .select({ id: postLikes.id })
    .from(postLikes)
    .where(and(eq(postLikes.userId, me.id), eq(postLikes.postId, post.id)))
    .limit(1);
  if (existing[0]) return;

  await db.transaction(async (tx) => {
    await tx.insert(postLikes).values({ userId: me.id, postId: post.id });
    if (post.authorId !== me.id) {
      await notify(
        {
          userId: post.authorId,
          kind: "social.like",
          title: `@${me.username} gönderinizi beğendi.`,
          href: `/social/posts/${post.id}`,
        },
        tx,
      );
    }
  });
}

export async function unlikePost(actor: Actor, postId: string): Promise<void> {
  assertMayPost(actor);
  if (!z.uuid().safeParse(postId).success) throw badRequest("Gönderi geçersiz.");
  await db.delete(postLikes).where(and(eq(postLikes.userId, actor.id), eq(postLikes.postId, postId)));
}

export async function repostPost(actor: Actor, postId: string): Promise<void> {
  const me = await requireMember(actor);
  const post = await reachablePost(me.id, postId);

  const existing = await db
    .select({ id: postReposts.id })
    .from(postReposts)
    .where(and(eq(postReposts.userId, me.id), eq(postReposts.postId, post.id)))
    .limit(1);
  if (existing[0]) return;

  await db.transaction(async (tx) => {
    await tx.insert(postReposts).values({ userId: me.id, postId: post.id });
    if (post.authorId !== me.id) {
      await notify(
        {
          userId: post.authorId,
          kind: "social.repost",
          title: `@${me.username} gönderinizi yeniden paylaştı.`,
          href: `/social/posts/${post.id}`,
        },
        tx,
      );
    }
  });
}

export async function unrepostPost(actor: Actor, postId: string): Promise<void> {
  assertMayPost(actor);
  if (!z.uuid().safeParse(postId).success) throw badRequest("Gönderi geçersiz.");
  await db
    .delete(postReposts)
    .where(and(eq(postReposts.userId, actor.id), eq(postReposts.postId, postId)));
}

/** Saving is private, so it asks for no handle (like saving an article). */
export async function bookmarkPost(actor: Actor, postId: string): Promise<void> {
  assertMayPost(actor);
  const post = await reachablePost(actor.id, postId);

  const existing = await db
    .select({ id: bookmarks.id })
    .from(bookmarks)
    .where(and(eq(bookmarks.userId, actor.id), eq(bookmarks.postId, post.id)))
    .limit(1);
  if (existing[0]) return;

  await db.insert(bookmarks).values({ userId: actor.id, postId: post.id });
}

export async function removePostBookmark(actor: Actor, postId: string): Promise<void> {
  if (!z.uuid().safeParse(postId).success) throw badRequest("Gönderi geçersiz.");
  await db.delete(bookmarks).where(and(eq(bookmarks.userId, actor.id), eq(bookmarks.postId, postId)));
}

/* ------------------------------------------------------------------ */
/* Timelines                                                           */
/* ------------------------------------------------------------------ */

/** The member's own posts and those of the people they follow, reposts included. */
export async function listHomeFeed(actor: Actor, limit = 50): Promise<PostView[]> {
  return (await listHomeFeedPage(actor, limit, null)).posts;
}

/** A page of posts plus where the next page starts; the mobile feed scrolls with it (D-406). */
export type PostPage = { posts: PostView[]; nextCursor: string | null };

/**
 * The home feed one page at a time. `before` is the timeline moment the last
 * page ended at (a post's or a repost's time), so pages never overlap.
 */
export async function listHomeFeedPage(actor: Actor, limit = 50, before: PageCursor | null = null): Promise<PostPage> {
  // The three lookups do not depend on each other; each used to wait for the last
  const [me, blocked, followed] = await Promise.all([
    requireMember(actor),
    blockedIdsFor(actor.id),
    followedIdsFor(actor.id),
  ]);
  const authorIds = [me.id, ...followed];

  const [own, reposts] = await Promise.all([
    db
      .select({ key: posts.id, postId: posts.id, at: posts.createdAt })
      .from(posts)
      .where(
        and(
          inArray(posts.authorId, authorIds),
          isNull(posts.replyToId),
          isNull(posts.deletedAt),
          afterCursor(before, posts.createdAt, posts.id, "p"),
        ),
      )
      .orderBy(...cursorOrder(posts.createdAt, posts.id))
      .limit(limit),
    db
      .select({
        key: postReposts.id,
        postId: postReposts.postId,
        at: postReposts.createdAt,
        username: users.username,
        role: users.role, isMainEditor: users.isMainEditor,
        avatarMediaId: users.avatarMediaId,
      })
      .from(postReposts)
      .innerJoin(users, eq(postReposts.userId, users.id))
      .where(
        and(
          inArray(postReposts.userId, authorIds),
          ...visibleAuthor,
          afterCursor(before, postReposts.createdAt, postReposts.id, "r"),
        ),
      )
      .orderBy(...cursorOrder(postReposts.createdAt, postReposts.id))
      .limit(limit),
  ]);

  // One order for both sources, the same one the cursor pages by
  const ordered = [
    ...own.map((row) => ({ kind: "p", id: row.key, postId: row.postId, at: row.at, repostedBy: null })),
    ...reposts.map((row) => ({
      kind: "r",
      id: row.key,
      postId: row.postId,
      at: row.at,
      repostedBy: { username: row.username!, role: row.role, isMainEditor: row.isMainEditor, avatarUrl: mediaUrl(row.avatarMediaId) },
    })),
  ]
    .sort(compareEntries)
    .slice(0, limit);
  const entries = mergeTimeline<Entry>(ordered, limit);

  // The cursor follows the raw rows, not what survives dedupe and blocking
  const last = ordered[ordered.length - 1];
  return {
    posts: await hydrate(me.id, entries, blocked),
    nextCursor: ordered.length === limit && last ? encodeCursor(last.at, last.kind, last.id) : null,
  };
}

/** Explore: the last thirty days' top-level posts, ranked by a plain rule. */
/**
 * The most liked, then reposted, then newest top-level posts. The web keeps
 * the last 30 days; the app passes `windowDays: null` for all time (D-406).
 * Candidates are picked by the same rule in SQL, so an old popular post is
 * not crowded out by the newest 200.
 */
export async function listExplorePosts(
  actor: Actor,
  limit = 30,
  { windowDays = EXPLORE_WINDOW_DAYS }: { windowDays?: number | null } = {},
): Promise<PostView[]> {
  assertMayPost(actor);
  const since = windowDays === null ? null : new Date(Date.now() - windowDays * 86_400_000);
  const likes = sql<number>`(select count(*) from ${postLikes} where ${postLikes.postId} = ${posts.id})`;
  const reposts = sql<number>`(select count(*) from ${postReposts} where ${postReposts.postId} = ${posts.id})`;

  const [blocked, candidates] = await Promise.all([
    blockedIdsFor(actor.id),
    db
      .select({ postId: posts.id, at: posts.createdAt })
      .from(posts)
      .where(and(isNull(posts.replyToId), isNull(posts.deletedAt), since ? gte(posts.createdAt, since) : undefined))
      .orderBy(desc(likes), desc(reposts), desc(posts.createdAt))
      .limit(200),
  ]);

  const views = await hydrate(
    actor.id,
    candidates.map((row) => ({ ...row, repostedBy: null })),
    blocked,
  );
  return rankExplorePosts(views).slice(0, limit);
}

/** Friends of friends first; when that runs short, the most followed members. */
/** Posts whose text contains the query, newest first, as the viewer may see them (D-412). */
export async function searchPosts(actor: Actor, rawQuery: string, limit = 20): Promise<PostView[]> {
  assertMayPost(actor);
  const query = rawQuery.trim().slice(0, 60);
  if (query.length < 2) return [];
  const [blocked, candidates] = await Promise.all([
    blockedIdsFor(actor.id),
    db
      .select({ postId: posts.id, at: posts.createdAt })
      .from(posts)
      .where(and(isNull(posts.deletedAt), ilike(posts.body, containsPattern(query))))
      .orderBy(desc(posts.createdAt))
      .limit(limit),
  ]);
  return hydrate(actor.id, candidates.map((row) => ({ ...row, repostedBy: null })), blocked);
}

export async function suggestMembers(actor: Actor, limit = 5): Promise<MemberListItem[]> {
  assertMayPost(actor);
  const [blocked, followedIds] = await Promise.all([blockedIdsFor(actor.id), followedIdsFor(actor.id)]);
  const exclude = new Set([actor.id, ...followedIds, ...blocked]);

  const secondDegree =
    followedIds.length === 0
      ? []
      : await db
          .select({ id: follows.followeeId })
          .from(follows)
          .where(inArray(follows.followerId, followedIds));

  const candidates = rankSuggestions(
    secondDegree.map((row) => row.id),
    exclude,
  );

  if (candidates.length < limit) {
    // Both fallbacks are fetched together and used in order: the most followed
    // first, then members who picked a handle, newest first, because a young
    // community has few follows to learn from (D-139). Asking for the second
    // only after the first cost another round trip (D-172).
    const [popular, recent] = await Promise.all([
      db
        .select({ id: follows.followeeId, value: count() })
        .from(follows)
        .groupBy(follows.followeeId)
        .orderBy(desc(count()))
        .limit(50),
      db
        .select({ id: users.id })
        .from(users)
        .where(and(...visibleAuthor))
        .orderBy(desc(users.createdAt))
        .limit(50),
    ]);
    for (const row of popular) {
      if (!exclude.has(row.id) && !candidates.includes(row.id)) candidates.push(row.id);
    }
    if (candidates.length < limit) {
      for (const row of recent) {
        if (!exclude.has(row.id) && !candidates.includes(row.id)) candidates.push(row.id);
      }
    }
  }

  const shortlist = candidates.slice(0, limit * 3);
  if (shortlist.length === 0) return [];

  const rows = await db
    .select({ id: users.id, username: users.username, role: users.role, isMainEditor: users.isMainEditor, avatarMediaId: users.avatarMediaId })
    .from(users)
    .where(and(inArray(users.id, shortlist), ...visibleAuthor));

  const byId = new Map(rows.map((row) => [row.id, row]));
  return shortlist
    .map((id) => byId.get(id))
    .filter((row): row is { id: string; username: string; role: Role; isMainEditor: boolean; avatarMediaId: string | null } =>
      Boolean(row?.username),
    )
    .slice(0, limit)
    .map(({ username, role, isMainEditor, avatarMediaId }) => ({
      username,
      role,
      isMainEditor,
      avatarUrl: mediaUrl(avatarMediaId),
    }));
}

export type ProfileTab = "posts" | "replies" | "favorites";

/** How many posts a profile shows at once; the design draws a pager (D-150). */
export const PROFILE_PAGE_SIZE = 10;

type ProfileOwner = { id: string; username: string; role: Role; isMainEditor: boolean; avatarUrl: string | null };

/** One page of a tab's entries, newest first. */
async function profileEntries(
  profile: ProfileOwner,
  tab: ProfileTab,
  limit: number,
  offset: number,
): Promise<Entry[]> {
  if (tab === "favorites") {
    const likes = await db
      .select({ postId: postLikes.postId, at: postLikes.createdAt })
      .from(postLikes)
      .where(eq(postLikes.userId, profile.id))
      .orderBy(desc(postLikes.createdAt))
      .limit(limit)
      .offset(offset);
    return likes.map((row) => ({ ...row, repostedBy: null }));
  }

  if (tab === "replies") {
    const replies = await db
      .select({ postId: posts.id, at: posts.createdAt })
      .from(posts)
      .where(and(eq(posts.authorId, profile.id), isNotNull(posts.replyToId), isNull(posts.deletedAt)))
      .orderBy(desc(posts.createdAt))
      .limit(limit)
      .offset(offset);
    return replies.map((row) => ({ ...row, repostedBy: null }));
  }

  const author: PostAuthor = { username: profile.username, role: profile.role, isMainEditor: profile.isMainEditor, avatarUrl: profile.avatarUrl };
  // Two sources become one timeline, so each is read down to the end of the
  // asked-for page and the window is cut only after they are merged
  const reach = limit + offset;
  const [own, reposts] = await Promise.all([
    db
      .select({ postId: posts.id, at: posts.createdAt })
      .from(posts)
      .where(and(eq(posts.authorId, profile.id), isNull(posts.replyToId), isNull(posts.deletedAt)))
      .orderBy(desc(posts.createdAt))
      .limit(reach),
    db
      .select({ postId: postReposts.postId, at: postReposts.createdAt })
      .from(postReposts)
      .where(eq(postReposts.userId, profile.id))
      .orderBy(desc(postReposts.createdAt))
      .limit(reach),
  ]);

  return mergeTimeline<Entry>(
    [
      ...own.map((row) => ({ ...row, repostedBy: null })),
      ...reposts.map((row) => ({ ...row, repostedBy: author })),
    ],
    reach,
  ).slice(offset);
}

/**
 * How many entries the tab holds, as stored. A liked or reposted post that is
 * hidden from this viewer drops out while hydrating, so the number is an upper
 * bound and the last page can come up short.
 */
async function countProfileEntries(profileId: string, tab: ProfileTab): Promise<number> {
  if (tab === "favorites") {
    const [row] = await db
      .select({ value: count() })
      .from(postLikes)
      .where(eq(postLikes.userId, profileId));
    return row?.value ?? 0;
  }

  if (tab === "replies") {
    const [row] = await db
      .select({ value: count() })
      .from(posts)
      .where(and(eq(posts.authorId, profileId), isNotNull(posts.replyToId), isNull(posts.deletedAt)));
    return row?.value ?? 0;
  }

  const [[own], [reposts]] = await Promise.all([
    db
      .select({ value: count() })
      .from(posts)
      .where(and(eq(posts.authorId, profileId), isNull(posts.replyToId), isNull(posts.deletedAt))),
    db.select({ value: count() }).from(postReposts).where(eq(postReposts.userId, profileId)),
  ]);
  return (own?.value ?? 0) + (reposts?.value ?? 0);
}

export type ProfileFeed = {
  posts: PostView[];
  /** 1-based and already pulled back into range. */
  page: number;
  pageCount: number;
};

/**
 * One page of a profile's tab. Likes are shown to the profile owner alone: a
 * list of what someone liked says more about them than they chose to publish
 * (D-090).
 */
export async function listProfileFeed(
  actor: Actor,
  rawUsername: string,
  tab: ProfileTab,
  page = 1,
  pageSize = PROFILE_PAGE_SIZE,
): Promise<ProfileFeed> {
  const profile = await getProfile(actor, rawUsername);
  if (tab === "favorites" && !profile.isSelf) {
    throw forbidden("Beğeniler yalnızca profil sahibine görünür.");
  }

  const [blocked, total] = await Promise.all([
    blockedIdsFor(actor.id),
    countProfileEntries(profile.id, tab),
  ]);

  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  // An address typed by hand ("?sayfa=99") lands on the last page, not an error
  const current = Math.min(Math.max(1, Math.trunc(page) || 1), pageCount);

  const entries = await profileEntries(profile, tab, pageSize, (current - 1) * pageSize);
  return { posts: await hydrate(actor.id, entries, blocked), page: current, pageCount };
}

/** A profile's tab without the pager, for callers that want one plain list. */
export async function listProfilePosts(
  actor: Actor,
  rawUsername: string,
  tab: ProfileTab,
  limit = 50,
): Promise<PostView[]> {
  return (await listProfileFeed(actor, rawUsername, tab, 1, limit)).posts;
}

/** A reply on one of the member's posts, as the profile's side column lists it. */
export type ProfileComment = {
  id: string;
  body: string;
  createdAt: Date;
  author: PostAuthor;
};

/**
 * The newest replies the community left on this profile's posts (D-150). The
 * member's own answers stay out: the card is what other people said.
 */
export async function listProfileComments(
  actor: Actor,
  rawUsername: string,
  limit = 5,
): Promise<ProfileComment[]> {
  const [profile, blocked] = await Promise.all([getProfile(actor, rawUsername), blockedIdsFor(actor.id)]);
  const answered = alias(posts, "answered_post");

  const rows = await db
    .select({
      id: posts.id,
      body: posts.body,
      createdAt: posts.createdAt,
      username: users.username,
      role: users.role, isMainEditor: users.isMainEditor,
      avatarMediaId: users.avatarMediaId,
    })
    .from(posts)
    .innerJoin(answered, eq(posts.replyToId, answered.id))
    .innerJoin(users, eq(posts.authorId, users.id))
    .where(
      and(
        eq(answered.authorId, profile.id),
        isNull(answered.deletedAt),
        isNull(posts.deletedAt),
        ne(posts.authorId, profile.id),
        ...visibleAuthor,
        ...(blocked.length > 0 ? [notInArray(posts.authorId, blocked)] : []),
      ),
    )
    .orderBy(desc(posts.createdAt))
    .limit(limit);

  return rows.flatMap((row) =>
    row.username === null
      ? []
      : [
          {
            id: row.id,
            body: row.body,
            createdAt: row.createdAt,
            author: { username: row.username, role: row.role, isMainEditor: row.isMainEditor, avatarUrl: mediaUrl(row.avatarMediaId) },
          },
        ],
  );
}

/** A post with the post it answers and its replies, oldest reply first. */
export async function getPostThread(actor: Actor, postId: string) {
  assertMayPost(actor);
  if (!z.uuid().safeParse(postId).success) throw notFound("Gönderi bulunamadı.");
  const [blocked, replyRows] = await Promise.all([
    blockedIdsFor(actor.id),
    db
      .select({ postId: posts.id, at: posts.createdAt })
      .from(posts)
      .where(and(eq(posts.replyToId, postId), isNull(posts.deletedAt)))
      .orderBy(asc(posts.createdAt))
      .limit(200),
  ]);

  // Replies are shown only once the post itself proves visible, but they can be
  // prepared alongside it rather than after it
  const [[post], replies] = await Promise.all([
    hydrate(actor.id, [{ postId, at: new Date(), repostedBy: null }], blocked),
    hydrate(
      actor.id,
      replyRows.map((row) => ({ ...row, repostedBy: null })),
      blocked,
    ),
  ]);
  if (!post) throw notFound("Gönderi bulunamadı.");

  const parent = post.replyTo
    ? ((await hydrate(actor.id, [{ postId: post.replyTo.id, at: new Date(), repostedBy: null }], blocked))[0] ?? null)
    : null;

  return { post, parent, replies };
}

/** A community's top-level posts, newest first. */
export async function listCommunityPosts(
  actor: Actor,
  communityId: string,
  limit = 50,
  before: PageCursor | null = null,
): Promise<PostView[]> {
  return (await listCommunityPostsPage(actor, communityId, limit, before)).posts;
}

/** A page of one community's posts, with the cursor of its last raw row. */
export async function listCommunityPostsPage(
  actor: Actor,
  communityId: string,
  limit = 50,
  before: PageCursor | null = null,
): Promise<PostPage> {
  assertMayPost(actor);
  const [blocked, rows] = await Promise.all([
    blockedIdsFor(actor.id),
    db
      .select({ postId: posts.id, at: posts.createdAt })
      .from(posts)
      .where(
        and(
          eq(posts.communityId, communityId),
          isNull(posts.replyToId),
          isNull(posts.deletedAt),
          afterCursor(before, posts.createdAt, posts.id, "p"),
        ),
      )
      .orderBy(...cursorOrder(posts.createdAt, posts.id))
      .limit(limit),
  ]);
  const last = rows[rows.length - 1];
  return {
    posts: await hydrate(actor.id, rows.map((row) => ({ ...row, repostedBy: null })), blocked),
    // From the raw rows: a blocked author's post must not end the list early
    nextCursor: rows.length === limit && last ? encodeCursor(last.at, "p", last.postId) : null,
  };
}

export async function listBookmarkedPosts(actor: Actor): Promise<PostView[]> {
  assertMayPost(actor);
  const [blocked, saved] = await Promise.all([
    blockedIdsFor(actor.id),
    db
      .select({ postId: bookmarks.postId, at: bookmarks.createdAt })
      .from(bookmarks)
      .where(and(eq(bookmarks.userId, actor.id), isNotNull(bookmarks.postId)))
      .orderBy(desc(bookmarks.createdAt)),
  ]);

  return hydrate(
    actor.id,
    saved.map((row) => ({ postId: row.postId!, at: row.at, repostedBy: null })),
    blocked,
  );
}

/* ------------------------------------------------------------------ */
/* Moderation                                                          */
/* ------------------------------------------------------------------ */

export async function removePostAsModerator(
  actor: Actor,
  postId: string,
  meta: RequestMeta,
): Promise<void> {
  if (!canModerateCommunity(actor)) throw forbidden();
  if (!z.uuid().safeParse(postId).success) throw badRequest("Gönderi geçersiz.");

  const now = new Date();
  const updated = await db
    .update(posts)
    .set({ deletedAt: now, removedBy: actor.id, updatedAt: now })
    .where(and(eq(posts.id, postId), isNull(posts.deletedAt)))
    .returning({ id: posts.id });
  if (updated.length === 0) throw notFound("Gönderi bulunamadı.");

  await writeAudit({
    actorId: actor.id,
    action: "social.post_removed",
    entityType: "posts",
    entityId: postId,
    ip: meta.ip,
  });
}

/** Posts shared in the last days, and how many of them a moderator took down, for the panel (D-180). */
export async function countRecentPostActivity(
  actor: Actor,
  days = 7,
  now: Date = new Date(),
): Promise<{ shared: number; removed: number }> {
  if (!canModerateCommunity(actor)) throw forbidden();
  const since = new Date(now.getTime() - days * 86_400_000);

  const [[shared], [removed]] = await Promise.all([
    db.select({ value: count() }).from(posts).where(gte(posts.createdAt, since)),
    db
      .select({ value: count() })
      .from(posts)
      .where(and(gte(posts.createdAt, since), isNotNull(posts.removedBy))),
  ]);
  return { shared: shared?.value ?? 0, removed: removed?.value ?? 0 };
}

/** The newest posts, removed ones included, for the moderation screen. */
export async function listRecentPostsForAdmin(actor: Actor, limit = 150) {
  if (!canModerateCommunity(actor)) throw forbidden();

  return db
    .select({
      id: posts.id,
      body: posts.body,
      createdAt: posts.createdAt,
      deletedAt: posts.deletedAt,
      removedBy: posts.removedBy,
      authorName: users.displayName,
      authorUsername: users.username,
      authorPenName: users.penName,
      authorPenNameSlug: users.penNameSlug,
    })
    .from(posts)
    .leftJoin(users, eq(posts.authorId, users.id))
    .orderBy(desc(posts.createdAt))
    .limit(limit);
}

/** Deleted or removed posts past their year (KVKK notice, D-090). */
export async function pruneDeletedPosts(now: Date = new Date()): Promise<number> {
  const removed = await db
    .delete(posts)
    .where(and(isNotNull(posts.deletedAt), lt(posts.deletedAt, trafficCutoff(now))))
    .returning({ id: posts.id });
  return removed.length;
}
