/** D-412: one search over articles, members and posts; guests get articles only. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db, type Database } from "@/db/client";
import { sessions } from "@/db/schema";
import { hashToken, randomToken } from "@/lib/crypto";
import { env } from "@/lib/env";
import { setBackgroundRunner } from "@/lib/background";
import { setUsername } from "@/services/social";
import { createPost } from "@/services/posts";
import { GET as search } from "@/app/api/mobile/v1/search/route";
import { resetTables, setupTestDatabase, teardownTestDatabase } from "../helpers/db";
import { actorOf, createUser, noMeta } from "../helpers/factories";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));

let database: Database;
beforeAll(async () => {
  database = await setupTestDatabase();
  setBackgroundRunner(async () => {});
});
afterAll(async () => {
  setBackgroundRunner(null);
  await teardownTestDatabase();
});
beforeEach(async () => {
  await resetTables(database);
});

function request(q: string, token?: string) {
  return new Request(`http://localhost:3001/api/mobile/v1/search?q=${encodeURIComponent(q)}`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
}

describe("GET /search", () => {
  it("finds members and posts for a member, nothing of the community for a guest", async () => {
    const author = await createUser();
    await setUsername(actorOf(author), { username: "kuzgun_yazar" }, noMeta);
    await createPost(actorOf(author), { body: "Gotik romanlar üzerine bir not" }, noMeta);

    const guest = (await (await search(request("gotik"))).json()) as { members: unknown[]; posts: unknown[] };
    expect(guest.members).toHaveLength(0);
    expect(guest.posts).toHaveLength(0);

    const token = randomToken();
    // Someone else searches: a member's own name is left out of their search
    const viewer = await createUser();
    await setUsername(actorOf(viewer), { username: "okur_bir" }, noMeta);
    await db.insert(sessions).values({ userId: viewer.id, tokenHash: hashToken(token, env().SESSION_SECRET), expiresAt: new Date(Date.now() + 86_400_000) });
    const member = (await (await search(request("gotik", token))).json()) as { posts: { body: string }[] };
    const byName = (await (await search(request("kuzgun", token))).json()) as { members: { username: string }[] };
    expect(member.posts.map((post) => post.body)).toEqual(["Gotik romanlar üzerine bir not"]);
    expect(byName.members.map((row) => row.username)).toContain("kuzgun_yazar");
  });
});
