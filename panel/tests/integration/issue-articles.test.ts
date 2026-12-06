/**
 * An issue's articles on the web (D-401): pages tied to the article they
 * carry, the designed page's text layer filled from the article, the bulk
 * publish and daily schedule going through the guarded transition, and the
 * public side — the "read in the magazine" link, search, "Rastgele Oku" and
 * the feed.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { db, type Database } from "@/db/client";
import { articleMedia, articles, issuePages, issues, media, users } from "@/db/schema";
import { isAppError } from "@/lib/errors";
import { addPageImage, listIssuePages } from "@/services/issue-pages";
import { createIssue, setIssueStatus } from "@/services/issues";
import { linkIssueArticles, publishIssueArticlesNow, scheduleIssueArticlesDaily } from "@/services/issue-articles";
import { getPublicArticle, listRecentArticles, pickRandomArticle } from "@/services/public";
import { GET as feed } from "@/app/rss.xml/route";
import { resetTables, setupTestDatabase, teardownTestDatabase } from "../helpers/db";
import { actorOf, createUser, noMeta } from "../helpers/factories";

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

const png = (colour: string) =>
  sharp({ create: { width: 120, height: 170, channels: 3, background: colour } }).png().toBuffer();

let counter = 0;

/** A published issue of two designed pages: a section opener and an article page. */
async function issueWithPages(status: "published" | "planning" = "published", number = 2) {
  const admin = actorOf(await createUser({ role: "admin" }));
  const issue = await createIssue(admin, { number, title: "GOTHIC", theme: "GOTHIC" }, noMeta);
  for (const colour of ["#6b1d2f", "#222222"]) {
    await addPageImage(admin, issue.id, { buffer: await png(colour), fileName: "sayfa.png", declaredMime: "image/png" }, noMeta);
  }
  const [opener, articlePage] = await listIssuePages(admin, issue.id);
  await db.update(issuePages).set({ tocTitle: "Film, Dizi & Kitap" }).where(eq(issuePages.id, opener!.id));
  await db.update(issuePages).set({ tocTitle: "Duvarların Ardında Öteki Dünya: Coraline" }).where(eq(issuePages.id, articlePage!.id));
  if (status === "published") await setIssueStatus(admin, issue.id, "published", noMeta);
  return { admin, issue, opener: opener!, articlePage: articlePage! };
}

async function article(
  issueId: string,
  title: string,
  options: { status?: "ready_for_publishing" | "published" | "archived"; body?: string; authorId?: string } = {},
) {
  counter += 1;
  const [row] = await db
    .insert(articles)
    .values({
      issueId,
      title,
      slug: `yazi-${counter}`,
      category: "Film, Dizi & Kitap",
      bodyMarkdown: options.body ?? "Coraline **kapının** ardında başka bir ev bulur.",
      status: options.status ?? "ready_for_publishing",
      publishedAt: options.status === "published" ? new Date() : null,
      authorId: options.authorId ?? null,
    })
    .returning();
  return row!;
}

async function penNamed<T extends { id: string }>(user: T): Promise<T> {
  await db.update(users).set({ penName: "Gece Kuşu" }).where(eq(users.id, user.id));
  return user;
}

async function pageRow(id: string) {
  const [row] = await db.select().from(issuePages).where(eq(issuePages.id, id));
  return row!;
}

async function refusal(promise: Promise<unknown>): Promise<number> {
  try {
    await promise;
  } catch (error) {
    if (isAppError(error)) return error.status;
    throw error;
  }
  throw new Error("expected a refusal");
}

describe("linkIssueArticles", () => {
  it("ties the page to its article and gives the designed page the article's words", async () => {
    const { admin, issue, opener, articlePage } = await issueWithPages();
    const coraline = await article(issue.id, "DUVARLARIN ARDINDA ÖTEKİ DÜNYA: CORALINE");
    await article(issue.id, "Coraline", { status: "archived" });
    await article(issue.id, "Streetwear");

    const report = await linkIssueArticles(admin, issue.id, noMeta);

    expect(report.linked).toBe(1);
    expect(report.transcripts).toBe(1);
    expect(report.unmatched).toEqual(["Streetwear"]);
    const linked = await pageRow(articlePage.id);
    expect(linked.articleId).toBe(coraline.id);
    expect(linked.transcript).toBe("DUVARLARIN ARDINDA ÖTEKİ DÜNYA: CORALINE\n\nCoraline kapının ardında başka bir ev bulur.");
    expect((await pageRow(opener.id)).articleId).toBeNull();
  });

  it("leaves a text layer typed in the panel as it is", async () => {
    const { admin, issue, articlePage } = await issueWithPages();
    await article(issue.id, "Duvarların Ardında Öteki Dünya: Coraline");
    await db.update(issuePages).set({ transcript: "Elle yazılmış metin" }).where(eq(issuePages.id, articlePage.id));

    const report = await linkIssueArticles(admin, issue.id, noMeta);

    expect(report.transcripts).toBe(0);
    expect((await pageRow(articlePage.id)).transcript).toBe("Elle yazılmış metin");
  });

  it("is for admins only, and only for a published issue", async () => {
    const { issue } = await issueWithPages();
    const editor = actorOf(await createUser({ role: "editor" }));
    expect(await refusal(linkIssueArticles(editor, issue.id, noMeta))).toBe(403);

    const draft = await issueWithPages("planning", 3);
    expect(await refusal(linkIssueArticles(draft.admin, draft.issue.id, noMeta))).toBe(409);
  });
});

describe("publishing an issue's articles", () => {
  it("goes through the guarded transition and reports what the guard stopped", async () => {
    const { admin, issue } = await issueWithPages();
    const coraline = await article(issue.id, "Duvarların Ardında Öteki Dünya: Coraline");
    const stopped = await article(issue.id, "Lisanssız görselli yazı");
    await db.insert(media).values({ storageKey: "x/lisanssiz.png", mime: "image/png", size: 1 }).returning().then(
      ([row]) => db.insert(articleMedia).values({ articleId: stopped.id, mediaId: row!.id }),
    );

    const report = await publishIssueArticlesNow(admin, issue.id, noMeta);

    // No per-work form any more (D-403); an unlicensed picture still stops one
    expect(report.done.map((row) => row.title)).toEqual([coraline.title]);
    expect(report.refused.map((row) => row.title)).toEqual([stopped.title]);
    const [row] = await db.select().from(articles).where(eq(articles.id, stopped.id));
    expect(row!.status).toBe("ready_for_publishing");
  });

  it("refuses a day that is not a day, or one in the past", async () => {
    const { admin, issue } = await issueWithPages();
    expect(await refusal(scheduleIssueArticlesDaily(admin, issue.id, "31.12.2026", noMeta))).toBe(400);
    expect(
      await refusal(scheduleIssueArticlesDaily(admin, issue.id, "2026-12-01", noMeta, new Date("2026-12-06T10:00:00Z"))),
    ).toBe(400);
  });

  it("does not put out the articles of an issue readers cannot open", async () => {
    const { admin, issue } = await issueWithPages("planning");
    await article(issue.id, "Duvarların Ardında Öteki Dünya: Coraline");
    expect(await refusal(publishIssueArticlesNow(admin, issue.id, noMeta))).toBe(409);
    expect(await refusal(scheduleIssueArticlesDaily(admin, issue.id, "2099-01-01", noMeta))).toBe(409);
  });
});

describe("the public side", () => {
  it("links a published article to the page it starts on", async () => {
    const { admin, issue, articlePage } = await issueWithPages();
    const coraline = await article(issue.id, "Duvarların Ardında Öteki Dünya: Coraline", { status: "published" });
    await linkIssueArticles(admin, issue.id, noMeta);

    const shown = await getPublicArticle(coraline.slug);
    expect(shown.reader?.href).toBe(`/magazine/issues/2/oku?s=${articlePage.id}`);
    expect(shown.issueTitle).toBe("GOTHIC");

    const [listed] = await listRecentArticles(10);
    expect(listed!.readerHref).toBe(shown.reader!.href);
  });

  it("offers no magazine link while the issue is closed", async () => {
    const { admin, issue } = await issueWithPages();
    const coraline = await article(issue.id, "Duvarların Ardında Öteki Dünya: Coraline", { status: "published" });
    await linkIssueArticles(admin, issue.id, noMeta);
    await db.update(issues).set({ status: "archived" }).where(eq(issues.id, issue.id));

    expect((await getPublicArticle(coraline.slug)).reader).toBeNull();
  });

  it("finds an article by a word of its text or its writer's pen name", async () => {
    const { issue } = await issueWithPages();
    const writer = await penNamed(await createUser({ role: "writer" }));
    await article(issue.id, "Bir başlık", { status: "published", body: "Fenerin altında bir kedi.", authorId: writer.id });

    expect((await listRecentArticles(10, { query: "kedi" })).map((row) => row.title)).toEqual(["Bir başlık"]);
    expect((await listRecentArticles(10, { query: "gece kuşu" })).map((row) => row.title)).toEqual(["Bir başlık"]);
    expect(await listRecentArticles(10, { query: "köpek" })).toEqual([]);
  });

  it("picks at random among articles a magazine page carries, skipping what the tab was just given", async () => {
    const { admin, issue, opener, articlePage } = await issueWithPages();
    await db.update(issuePages).set({ tocTitle: "Web'e özel yazı" }).where(eq(issuePages.id, opener.id));
    const coraline = await article(issue.id, "Duvarların Ardında Öteki Dünya: Coraline", { status: "published" });
    const other = await article(issue.id, "Web'e özel yazı", { status: "published" });
    const pageless = await article(issue.id, "Sayfası olmayan yazı", { status: "published" });
    await linkIssueArticles(admin, issue.id, noMeta);

    expect(await pickRandomArticle([other.slug])).toEqual({
      slug: coraline.slug,
      href: `/magazine/issues/2/oku?s=${articlePage.id}`,
    });
    expect((await pickRandomArticle([coraline.slug]))!.slug).toBe(other.slug);
    // Both seen: start over, but never the very last one again; the pageless one never comes up
    expect((await pickRandomArticle([coraline.slug, other.slug]))!.slug).toBe(coraline.slug);
    expect((await pickRandomArticle([coraline.slug, other.slug, pageless.slug]))!.slug).not.toBe(pageless.slug);
  });

  it("lists published articles in the feed, pen names only", async () => {
    const { issue } = await issueWithPages();
    const writer = await penNamed(await createUser({ role: "writer", displayName: "Gerçek Ad" }));
    await article(issue.id, "Kediler & Fenerler", { status: "published", authorId: writer.id });
    await article(issue.id, "Henüz değil", { status: "ready_for_publishing" });

    const response = await feed();
    const xml = await response.text();

    expect(response.headers.get("content-type")).toContain("application/rss+xml");
    expect(xml).toContain("<title>Kediler &amp; Fenerler</title>");
    expect(xml).toContain("<dc:creator>Gece Kuşu</dc:creator>");
    expect(xml).not.toContain("Gerçek Ad");
    expect(xml).not.toContain("Henüz değil");
  });
});
