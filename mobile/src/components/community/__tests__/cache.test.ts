import type { Post } from "@/api/types";
import { charactersLeft, chatRows, matchesNotificationFilter, patchPostsIn, removePostIn, togglePatch, uniquePosts } from "../cache";

function post(id: string, extra: Partial<Post> = {}): Post {
  return {
    id,
    body: "metin",
    createdAt: "2026-12-07T10:00:00Z",
    author: { username: "ada", role: "user", isMainEditor: false, avatarUrl: null },
    replyTo: null,
    community: null,
    likeCount: 1,
    replyCount: 0,
    repostCount: 0,
    viewerLiked: false,
    viewerReposted: false,
    viewerBookmarked: false,
    isOwn: false,
    repostedBy: null,
    ...extra,
  };
}

describe("patchPostsIn", () => {
  it("patches every copy in infinite pages and threads, keeping untouched branches", () => {
    const other = { posts: [post("b")] };
    const data = { pages: [{ posts: [post("a"), post("c")] }, other], pageParams: [null, "x"] };
    const next = patchPostsIn(data, "a", togglePatch(post("a"), "like", true));
    expect(next.pages[0]!.posts[0]!.viewerLiked).toBe(true);
    expect(next.pages[0]!.posts[0]!.likeCount).toBe(2);
    expect(next.pages[1]).toBe(other);

    const thread = { post: post("a"), parent: null, replies: [post("a")] };
    const patched = patchPostsIn(thread, "a", { viewerBookmarked: true });
    expect(patched.post.viewerBookmarked).toBe(true);
    expect(patched.replies[0]!.viewerBookmarked).toBe(true);
  });

  it("returns the same object when the post is not there", () => {
    const data = { posts: [post("b")] };
    expect(patchPostsIn(data, "zzz", { viewerLiked: true })).toBe(data);
  });

  it("never drives a counter below zero", () => {
    expect(togglePatch(post("a", { likeCount: 0 }), "like", false).likeCount).toBe(0);
  });
});

describe("removePostIn", () => {
  it("drops the post from lists", () => {
    const next = removePostIn({ posts: [post("a"), post("b")] }, "a");
    expect(next.posts.map((p) => p.id)).toEqual(["b"]);
  });
});

describe("uniquePosts", () => {
  it("keeps a post and its repost apart but drops repeats across pages", () => {
    const repost = post("a", { repostedBy: { username: "can", role: "user", isMainEditor: false, avatarUrl: null } });
    const rows = uniquePosts([{ posts: [post("a"), repost] }, { posts: [post("a"), post("b")] }]);
    expect(rows).toHaveLength(3);
  });
});

describe("chatRows", () => {
  it("puts a day row above each day's first message, newest first", () => {
    const messages = [
      { id: "1", body: "a", createdAt: "2026-12-05T10:00:00Z", isOwn: true, readByOther: true },
      { id: "2", body: "b", createdAt: "2026-12-05T11:00:00Z", isOwn: false, readByOther: false },
      { id: "3", body: "c", createdAt: "2026-12-06T09:00:00Z", isOwn: true, readByOther: false },
    ];
    const rows = chatRows(messages, (iso) => iso.slice(0, 10), (iso) => iso.slice(0, 10));
    expect(rows.map((row) => (row.type === "day" ? `d${row.label}` : row.message.id))).toEqual([
      "3",
      "d2026-12-06",
      "2",
      "1",
      "d2026-12-05",
    ]);
  });
});

describe("matchesNotificationFilter", () => {
  it("groups likes and reposts as reactions", () => {
    expect(matchesNotificationFilter("social.repost", "reaction")).toBe(true);
    expect(matchesNotificationFilter("social.reply", "reaction")).toBe(false);
    expect(matchesNotificationFilter("editorial.whatever", "all")).toBe(true);
  });
});

describe("charactersLeft", () => {
  it("counts trimmed text like the server", () => {
    expect(charactersLeft("  abc  ", 10)).toBe(7);
  });
});
