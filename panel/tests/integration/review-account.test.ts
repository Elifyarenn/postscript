/** D-413: the App Store review account is a writer with one draft, made and removed by an admin. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db, type Database } from "@/db/client";
import { articles, issues, notifications, roleChanges, users } from "@/db/schema";
import { setBackgroundRunner } from "@/lib/background";
import { checkPasswordPolicy } from "@/lib/password";
import { prepareReviewAccount, removeReviewAccount, REVIEW_DRAFT_TITLE } from "@/services/review-account";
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

describe("review account (D-413)", () => {
  it("makes a writer through the normal promotion, with a draft and a welcome notification", async () => {
    const admin = await createUser({ role: "admin" });
    await db.insert(issues).values({ number: 90, title: "Açık sayı", status: "planning", adminOnly: false });
    const { userId, password } = await prepareReviewAccount(actorOf(admin), { email: "AppReview@Example.com" }, noMeta);

    expect(checkPasswordPolicy(password).ok).toBe(true);
    const [user] = await db.select().from(users).where(eq(users.id, userId));
    expect(user).toMatchObject({ email: "appreview@example.com", role: "writer", writerStatus: "active" });
    const changes = await db.select().from(roleChanges).where(eq(roleChanges.userId, userId));
    expect(changes.map((row) => [row.newRole, row.changedBy])).toEqual([["writer", admin.id]]);
    const drafts = await db.select().from(articles).where(eq(articles.authorId, userId));
    expect(drafts.map((row) => [row.title, row.status])).toEqual([[REVIEW_DRAFT_TITLE, "draft"]]);
    expect(await db.select().from(notifications).where(eq(notifications.userId, userId))).toHaveLength(1);

    // Running it again finishes the same account with a new password, not a second draft
    const again = await prepareReviewAccount(actorOf(admin), { email: "appreview@example.com" }, noMeta);
    expect(again.userId).toBe(userId);
    expect(again.password).not.toBe(password);
    expect(await db.select().from(articles).where(eq(articles.authorId, userId))).toHaveLength(1);
    expect(await db.select().from(roleChanges).where(eq(roleChanges.userId, userId))).toHaveLength(1);
    await removeReviewAccount(actorOf(admin), { email: "appreview@example.com" }, noMeta);
    const [after] = await db.select().from(users).where(eq(users.id, userId));
    expect(after!.role).toBe("user");
  });

  it("is refused to anyone but an admin, and never removes a real account", async () => {
    const editor = await createUser({ role: "editor" });
    await expect(prepareReviewAccount(actorOf(editor), { email: "x@example.com" }, noMeta)).rejects.toMatchObject({ status: 403 });
    const admin = await createUser({ role: "admin" });
    const real = await createUser({ role: "writer", writerStatus: "active" });
    await expect(removeReviewAccount(actorOf(admin), { email: real.email }, noMeta)).rejects.toMatchObject({ status: 409 });
  });
});
