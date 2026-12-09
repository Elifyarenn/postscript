/**
 * Pure helpers for keeping one post consistent across every cached list
 * (feed, community, explore, thread, profile, bookmarks) after a toggle, and
 * for laying out a conversation. Kept free of React so they can be tested.
 */
import type { ConversationMessage, Post } from "@/api/types";

export type PostPatch = Partial<Pick<Post, "viewerLiked" | "viewerReposted" | "viewerBookmarked" | "likeCount" | "repostCount" | "replyCount">>;

/** The counters a toggle changes, computed from the post as the screen shows it. */
export function togglePatch(post: Post, field: "like" | "repost" | "bookmark", on: boolean): PostPatch {
  if (field === "like") return { viewerLiked: on, likeCount: Math.max(0, post.likeCount + (on ? 1 : -1)) };
  if (field === "repost") return { viewerReposted: on, repostCount: Math.max(0, post.repostCount + (on ? 1 : -1)) };
  return { viewerBookmarked: on };
}

function isPost(value: unknown): value is Post {
  return !!value && typeof value === "object" && typeof (value as Post).id === "string" && typeof (value as Post).body === "string" && "author" in value;
}

/**
 * Walks any cached payload (infinite pages, `{ posts }`, `{ post, parent,
 * replies }`) and patches every copy of the post. Untouched branches keep
 * their identity so lists do not re-render needlessly.
 */
export function patchPostsIn<T>(data: T, postId: string, patch: PostPatch): T {
  return walk(data, (post) => (post.id === postId ? { ...post, ...patch } : post)) as T;
}

/** Drops a post (deleted or moderated) from every cached payload. */
export function removePostIn<T>(data: T, postId: string): T {
  return walk(data, (post) => (post.id === postId ? null : post)) as T;
}

function walk(value: unknown, map: (post: Post) => Post | null): unknown {
  if (Array.isArray(value)) {
    let changed = false;
    const next: unknown[] = [];
    for (const item of value) {
      if (isPost(item)) {
        const mapped = map(item);
        if (mapped !== item) changed = true;
        if (mapped) next.push(mapped);
      } else {
        const mapped = walk(item, map);
        if (mapped !== item) changed = true;
        next.push(mapped);
      }
    }
    return changed ? next : value;
  }
  if (value && typeof value === "object") {
    if (isPost(value)) return map(value) ?? null;
    let changed = false;
    const next: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      const mapped = walk(item, map);
      if (mapped !== item) changed = true;
      next[key] = mapped;
    }
    return changed ? next : value;
  }
  return value;
}

/** A feed row's key: the same post may arrive once itself and once as someone's repost. */
export function postKey(post: Post): string {
  return post.repostedBy ? `${post.id}:r:${post.repostedBy.username}` : post.id;
}

/** Joins cursor pages without repeating a row a later page also carried. */
export function uniquePosts(pages: { posts: Post[] }[]): Post[] {
  const seen = new Set<string>();
  const out: Post[] = [];
  for (const page of pages) {
    for (const post of page.posts) {
      const key = postKey(post);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(post);
    }
  }
  return out;
}

export type ChatRow =
  | { type: "day"; key: string; label: string }
  | { type: "message"; key: string; message: ConversationMessage; pending?: boolean; failed?: boolean };

/**
 * Messages (oldest first) → rows for an inverted list (newest first), with a
 * day separator above each day's first message.
 */
export function chatRows(
  messages: (ConversationMessage & { pending?: boolean; failed?: boolean })[],
  dayLabel: (iso: string) => string,
  dayKey: (iso: string) => string = (iso) => new Date(iso).toDateString(),
): ChatRow[] {
  const rows: ChatRow[] = [];
  let currentDay: string | null = null;
  for (const message of messages) {
    const day = dayKey(message.createdAt);
    if (day !== currentDay) {
      rows.push({ type: "day", key: `day:${day}`, label: dayLabel(message.createdAt) });
      currentDay = day;
    }
    rows.push({ type: "message", key: message.id, message, pending: message.pending, failed: message.failed });
  }
  return rows.reverse();
}

export type NotificationFilter = "all" | "follow" | "reaction" | "reply" | "mention" | "post" | "magazine";

export function matchesNotificationFilter(kind: string, filter: NotificationFilter): boolean {
  switch (filter) {
    case "all":
      return true;
    case "follow":
      return kind === "social.follow";
    case "reaction":
      return kind === "social.like" || kind === "social.repost";
    case "reply":
      return kind === "social.reply" || kind === "social.comment";
    case "mention":
      return kind === "social.mention";
    case "post":
      return kind === "social.post";
    case "magazine":
      return kind.startsWith("magazine.") || kind.startsWith("editorial.");
  }
}

/** Characters left, counted like the server (which trims first). */
export function charactersLeft(text: string, max: number): number {
  return max - text.trim().length;
}

export type NotificationGroup<T> = { head: T; more: number; ids: string[] };

/**
 * Folds runs of the same event on the same thing (five likes on one post)
 * into one row, newest first (D-411). Messages and broadcasts stay one per row.
 */
export function groupNotifications<T extends { id: string; kind: string; href: string | null; readAt: string | null }>(items: T[]): NotificationGroup<T & { readAt: string | null }>[] {
  const groups: NotificationGroup<T>[] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    const foldable = item.href !== null && !item.kind.startsWith("editorial.") && item.kind !== "social.direct_message";
    if (last && foldable && last.head.kind === item.kind && last.head.href === item.href) {
      last.more += 1;
      last.ids.push(item.id);
      // A group is unread while any of its rows is
      if (item.readAt === null && last.head.readAt !== null) last.head = { ...last.head, readAt: null };
      continue;
    }
    groups.push({ head: item, more: 0, ids: [item.id] });
  }
  return groups;
}
