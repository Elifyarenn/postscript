// An article shown on a member's profile by hand (D-402): admins only, audited, the byline's name untouched;
// the byline links to that profile, and category communities list their published articles (D-405)
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { db, type Database } from "@/db/client";
import { articles, auditLog, issues, users, writerAreas } from "@/db/schema";
import { isAppError } from "@/lib/errors";
import {
  articleProfileOf,
  assignArticleProfile,
  hasProfileArticles,
  isCategoryCommunity,
  listCategoryArticles,
  listProfileArticles,
} from "@/services/article-profiles";
import { getPublicArticle } from "@/services/public";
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

async function publishedIssueId() {
  const id = await testIssueId();
  await db.update(issues).set({ status: "published", publishedAt: new Date() }).where(eq(issues.id, id));
  return id;
}

async function article(
  status: "published" | "ready_for_publishing" | "archived",
  authorId: string,
  category = "Psikoloji",
) {
  const [row] = await db
    .insert(articles)
    .values({
      issueId: await publishedIssueId(),
      title: `Yazı ${status}`,
      slug: `yazi-${status}-${category.length}`,
      category,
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

describe("the byline and the Dergi Yazıları tabs (D-405)", () => {
  it("links the byline to the assigned profile, and to nothing without one", async () => {
    const admin = actorOf(await createUser({ role: "admin" }));
    const writer = await createUser({ role: "writer" });
    await member("ayse");
    const published = await article("published", writer.id);

    expect((await getPublicArticle(published.slug)).authorHref).toBeNull();
    await assignArticleProfile(admin, published.id, "ayse", noMeta);
    expect((await getPublicArticle(published.slug)).authorHref).toBe("/social/u/ayse");
  });

  it("lists a category's published articles only, and knows a category's community", async () => {
    const writer = await createUser({ role: "writer" });
    await db.insert(writerAreas).values({ name: "Tarih & Dünya" }).onConflictDoNothing();
    await article("published", writer.id, "Tarih & Dünya");
    await article("ready_for_publishing", writer.id, "Tarih & Dünya");
    await article("archived", writer.id, "Tarih & Dünya");
    await article("published", writer.id, "Psikoloji");

    expect((await listCategoryArticles("Tarih & Dünya")).map((row) => row.title)).toEqual(["Yazı published"]);
    expect(await isCategoryCommunity("Tarih & Dünya")).toBe(true);
    expect(await isCategoryCommunity("Sayı 01: Obsession")).toBe(false);
  });

  it("drops an article from the tabs once its issue is closed", async () => {
    const admin = actorOf(await createUser({ role: "admin" }));
    const writer = await createUser({ role: "writer" });
    await member("ayse");
    const published = await article("published", writer.id);
    await assignArticleProfile(admin, published.id, "ayse", noMeta);
    await db.update(issues).set({ status: "archived" }).where(eq(issues.id, published.issueId));

    expect(await listProfileArticles("ayse")).toEqual([]);
    expect(await listCategoryArticles("Psikoloji")).toEqual([]);
  });
});

describe("hasProfileArticles (D-407)", () => {
  it("is true only while a readable article is assigned to the profile", async () => {
    const writer = await createUser({ role: "writer" });
    const ayse = await member("ayse");
    expect(await hasProfileArticles("ayse")).toBe(false);
    const draft = await article("ready_for_publishing", writer.id);
    await db.update(articles).set({ profileUserId: ayse.id }).where(eq(articles.id, draft.id));
    expect(await hasProfileArticles("ayse")).toBe(false);
    const published = await article("published", writer.id, "Tarih");
    await db.update(articles).set({ profileUserId: ayse.id }).where(eq(articles.id, published.id));
    expect(await hasProfileArticles("ayse")).toBe(true);
  });
});
