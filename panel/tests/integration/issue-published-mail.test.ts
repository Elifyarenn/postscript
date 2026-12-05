/** The "issue is out" mail (D-398): only for a live issue, once per member, to active members only. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, type Database } from "@/db/client";
import { issues, mailJobs, users } from "@/db/schema";
import { isAppError } from "@/lib/errors";
import { queueIssuePublishedMail } from "@/services/issue-published-mail";
import { issuePublished } from "@emails/templates";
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

async function refusal(promise: Promise<unknown>) {
  return promise.then(
    () => null,
    (error: unknown) => (isAppError(error) ? error.status : error),
  );
}

describe("the issue-is-out mail", () => {
  it("waits for the issue to be published", async () => {
    const admin = actorOf(await createUser({ role: "admin" }));
    const issueId = await testIssueId();
    await db.update(issues).set({ status: "in_production" }).where(eq(issues.id, issueId));
    expect(await refusal(queueIssuePublishedMail(admin, issueId, noMeta))).toBe(409);
    expect(await db.select().from(mailJobs)).toHaveLength(0);
  });

  it("goes once to every active member and to nobody else", async () => {
    const admin = await createUser({ role: "admin" });
    const reader = await createUser({ role: "user" });
    const banned = await createUser({ role: "user" });
    const unverified = await createUser({ role: "user" });
    const gone = await createUser({ role: "user" });
    await db.update(users).set({ isBanned: true }).where(eq(users.id, banned.id));
    await db.update(users).set({ emailVerifiedAt: null }).where(eq(users.id, unverified.id));
    await db.update(users).set({ deletedAt: new Date() }).where(eq(users.id, gone.id));

    const issueId = await testIssueId();
    await db.update(issues).set({ status: "published", title: "Kış", blurb: "Soğuk bir sayı." }).where(eq(issues.id, issueId));

    const first = await queueIssuePublishedMail(actorOf(admin), issueId, noMeta);
    expect(first).toEqual({ queued: 2, recipients: 2 });
    const jobs = await db.select().from(mailJobs);
    expect(jobs.map((job) => job.recipient).sort()).toEqual([admin.email, reader.email].sort());
    expect(jobs[0]!.kind).toBe("issue_published");
    expect(jobs[0]!.subject).toContain("yayında: Kış");

    // A second press reaches only someone who joined since
    const late = await createUser({ role: "user" });
    const second = await queueIssuePublishedMail(actorOf(admin), issueId, noMeta);
    expect(second).toEqual({ queued: 1, recipients: 3 });
    const all = await db.select().from(mailJobs);
    expect(all.filter((job) => job.recipient === late.email)).toHaveLength(1);
    expect(all).toHaveLength(3);
  });

  it("says which issue, its blurb and where to read it", () => {
    const mail = issuePublished({ displayName: "Ada", number: 2, title: "Kış", blurb: "Soğuk bir sayı.", url: "https://x.test/magazine/issues/2" });
    expect(mail.subject).toBe("postscript · Sayı 2 yayında: Kış");
    expect(mail.text).toContain("Merhaba Ada,");
    expect(mail.text).toContain("Soğuk bir sayı.");
    expect(mail.text).toContain("https://x.test/magazine/issues/2");
    expect(issuePublished({ displayName: "Ada", number: 2, title: "Kış", blurb: null, url: "https://x.test" }).text).not.toContain("null");
  });

  it("is the admins' button", async () => {
    const editor = actorOf(await createUser({ role: "editor" }));
    const issueId = await testIssueId();
    await db.update(issues).set({ status: "published" }).where(eq(issues.id, issueId));
    expect(await refusal(queueIssuePublishedMail(editor, issueId, noMeta))).toBe(403);
  });
});
