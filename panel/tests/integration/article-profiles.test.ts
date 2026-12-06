// An article shown on a member's profile by hand (D-402): admins only, audited, the byline untouched
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { db, type Database } from "@/db/client";
import { articles, auditLog, users } from "@/db/schema";
import { isAppError } from "@/lib/errors";
import { articleProfileOf, assignArticleProfile, listProfileArticles } from "@/services/article-profiles";
import { resetTables, setupTestDatabase, teardownTestDatabase } from "../helpers/db";
import { actorOf, createUser, noMeta, testIssueId } from "../helpers/factories";

let database: Database;
beforeAll(async () => {
  database = await setupTestDatabase();
});
afterAll(async () => {
  await teardownTestDatabase();
});
beforeEach(async () => {
  await resetTables(database);
});

async function member(username: string) {
  const user = await createUser({ role: "user" });
  await db.update(users).set({ username }).where(eq(users.id, user.id));
  return user;
}

async function article(status: "published" | "ready_for_publishing", authorId: string) {
  const [row] = await db
    .insert(articles)
    .values({
      issueId: await testIssueId(),
      title: `Yazı ${status}`,
      slug: `yazi-${status}`,
      category: "Psikoloji",
      status,
      authorId,
      publishedAt: status === "published" ? new Date() : null,
    })
    .returning();
  return row!;
}

async function status(promise: Promise<unknown>): Promise<number> {
  try {
    await promise;
  } catch (error) {
    if (isAppError(error)) return error.status;
    throw error;
  }
  throw new Error("expected a refusal");
}

describe("assignArticleProfile", () => {
  it("sets, changes and clears the profile, never the author, and records each change", async () => {
    const admin = actorOf(await createUser({ role: "admin" }));
    const writer = await createUser({ role: "writer" });
    await member("ayse");
    await member("mehmet");
    const published = await article("published", writer.id);

    await assignArticleProfile(admin, published.id, "@Ayse", noMeta);
    expect(await articleProfileOf(published.id)).toBe("ayse");
    expect((await listProfileArticles("ayse")).map((row) => [row.title, row.category, row.issueNumber])).toEqual([
      ["Yazı published", "Psikoloji", 9999],
    ]);

    await assignArticleProfile(admin, published.id, "mehmet", noMeta);
    expect(await listProfileArticles("ayse")).toEqual([]);
    expect(await listProfileArticles("mehmet")).toHaveLength(1);

    await assignArticleProfile(admin, published.id, null, noMeta);
    expect(await articleProfileOf(published.id)).toBeNull();

    const [row] = await db.select().from(articles).where(eq(articles.id, published.id));
    expect(row!.authorId).toBe(writer.id);
    const audits = await db
      .select({ action: auditLog.action })
      .from(auditLog)
      .where(and(eq(auditLog.entityType, "articles"), eq(auditLog.entityId, published.id)));
    expect(audits.map((entry) => entry.action).sort()).toEqual([
      "article.profile_assigned",
      "article.profile_assigned",
      "article.profile_cleared",
    ]);
  });

  it("shows only published articles on the profile", async () => {
    const admin = actorOf(await createUser({ role: "admin" }));
    const writer = await createUser({ role: "writer" });
    await member("ayse");
    const waiting = await article("ready_for_publishing", writer.id);
    await assignArticleProfile(admin, waiting.id, "ayse", noMeta);
    expect(await listProfileArticles("ayse")).toEqual([]);
  });

  it("is for admins only and refuses an unknown handle", async () => {
    const admin = actorOf(await createUser({ role: "admin" }));
    const editor = actorOf(await createUser({ role: "editor" }));
    const writer = await createUser({ role: "writer" });
    await member("ayse");
    const published = await article("published", writer.id);

    expect(await status(assignArticleProfile(editor, published.id, "ayse", noMeta))).toBe(403);
    expect(await status(assignArticleProfile(admin, published.id, "yok-boyle", noMeta))).toBe(400);
  });
});
