/**
 * The licence a writer declares by submitting a work (D-238).
 *
 * The rules this pins down: the framework contract is accepted once; creating or
 * saving a draft grants nothing; the author's own "send to the editors" is the
 * declaration for that work and is recorded with its text, version, contract
 * version, who and when; an editor moving the same article along is not the
 * writer's declaration; a resubmission supersedes the previous declaration; a
 * new contract version never inherits an old acceptance; and works submitted
 * before any acceptance are not swept in.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, type Database } from "@/db/client";
import { agreementVersions, articleVersions, articles, rightsGrants, users } from "@/db/schema";
import { hasAcceptedCurrentAgreement, publishAgreementVersion } from "@/services/agreements";
import { hashDocument } from "@/lib/agreement/normalise";
import {
  createArticle,
  createArticleAsWriter,
  saveAndSubmitArticleAsWriter,
  transitionArticle,
  updateArticleAsWriter,
} from "@/services/articles";
import {
  articleHash,
  confirmUncoveredSubmissions,
  findLiveApproval,
  listUncoveredSubmissions,
} from "@/services/rights";
import { MemoryMailAdapter, setMailAdapter } from "@/lib/mail/transport";
import { MemoryStorageAdapter, setStorageAdapter } from "@/lib/storage";
import { isAppError } from "@/lib/errors";
import {
  resetTables,
  seedDefaultWriterAreas,
  setupTestDatabase,
  teardownTestDatabase,
} from "../helpers/db";
import {
  acceptCurrentContract,
  actorOf,
  createUser,
  noMeta,
  publishContract, testIssueId, acceptedLicence } from "../helpers/factories";
import type { Actor } from "@/lib/auth/rbac";

let database: Database;
const mailbox = new MemoryMailAdapter();
const storage = new MemoryStorageAdapter();

beforeAll(async () => {
  database = await setupTestDatabase();
  setMailAdapter(mailbox);
  setStorageAdapter(storage);
});

afterAll(async () => {
  await teardownTestDatabase();
});

beforeEach(async () => {
  await resetTables(database);
  await seedDefaultWriterAreas();
  mailbox.clear();
  storage.clear();
});

async function captureError(promise: Promise<unknown>) {
  try {
    await promise;
    return null;
  } catch (error) {
    return isAppError(error) ? error : null;
  }
}

/** An admin with a published contract, plus a writer who has accepted it. */
async function scenario(options: { accept?: boolean } = {}) {
  const admin = await createUser({ role: "admin", displayName: "Ayşe Admin" });
  await publishContract(actorOf(admin));

  const writer = await createUser({
    role: "writer",
    writerStatus: "active",
    displayName: "Ada Yazar",
  });
  await db
    .update(users)
    .set({ writerArea: "Sanat & Edebiyat" })
    .where(eq(users.id, writer.id));
  const withArea = { ...writer, writerStatus: "active" as const, writerArea: "Sanat & Edebiyat" };

  if (options.accept !== false) await acceptCurrentContract(writer);

  return {
    adminActor: actorOf(admin) as Actor,
    writer: withArea,
    writerActor: actorOf(withArea) as Actor,
  };
}

async function draftOf(writerActor: Actor, title: string, body = "İlk gövde.") {
  return createArticleAsWriter(
    writerActor,
    { issueId: await testIssueId(), title, bodyMarkdown: body, category: "Sanat & Edebiyat" },
    noMeta,
  );
}

describe("the licence declared by submitting", () => {
  it("records the work's text, version, contract version, writer and time", async () => {
    const { writerActor, writer } = await scenario();
    const draft = await draftOf(writerActor, "Gönderim Beyanı");

    // Writing and saving a draft is not a declaration
    expect(await findLiveApproval(draft.id)).toBeNull();
    await updateArticleAsWriter(
      writerActor,
      draft.id,
      { title: "Gönderim Beyanı", bodyMarkdown: "Son gövde.", category: "Sanat & Edebiyat" },
      noMeta,
    );
    expect(await findLiveApproval(draft.id)).toBeNull();

    await transitionArticle(writerActor, draft.id, "in_review", noMeta, await acceptedLicence(writerActor, draft.id));

    const grant = await findLiveApproval(draft.id);
    expect(grant?.status).toBe("signed");
    expect(grant?.grantorId).toBe(writer.id);
    expect(grant?.acceptedBodyMarkdown).toBe("Son gövde.");
    expect(grant?.formTextHash).toBe(articleHash("Son gövde."));
    expect(grant?.acceptedVersion).not.toBeNull();
    expect(grant?.agreementVersionId).not.toBeNull();
    expect(grant?.signedAt).toBeInstanceOf(Date);
  });

  it("refuses the submit until the contract has been accepted", async () => {
    const { writerActor } = await scenario({ accept: false });
    const draft = await draftOf(writerActor, "Sözleşmesiz");

    const error = await captureError(
      transitionArticle(writerActor, draft.id, "in_review", noMeta, await acceptedLicence(writerActor, draft.id)),
    );
    expect(error?.status).toBe(409);
    expect(error?.message).toContain("yazar sözleşmesini kabul");

    const [row] = await db.select().from(articles).where(eq(articles.id, draft.id));
    expect(row!.status).toBe("draft");
    expect(await findLiveApproval(draft.id)).toBeNull();
  });

  it("asks no contract of an admin writing their own article, but records the declaration (D-305)", async () => {
    const { adminActor } = await scenario({ accept: false });
    expect(await hasAcceptedCurrentAgreement(adminActor.id)).toBe(false);
    const draft = await draftOf(adminActor, "Kurucunun Yazısı");

    const sent = await transitionArticle(adminActor, draft.id, "in_review", noMeta, await acceptedLicence(adminActor, draft.id));
    expect(sent.status).toBe("in_review");
    const grant = await findLiveApproval(draft.id);
    expect(grant?.status).toBe("signed");
    expect(grant?.grantorId).toBe(adminActor.id);
  });

  it("does not treat an editor's transition as the writer's declaration", async () => {
    const { adminActor, writer } = await scenario();

    const article = await createArticle(
      adminActor,
      { issueId: await testIssueId(), title: "Editörün Gönderdiği", bodyMarkdown: "Gövde.", authorId: writer.id },
      noMeta,
    );
    await transitionArticle(adminActor, article.id, "in_review", noMeta, await acceptedLicence(adminActor, article.id));

    expect(await findLiveApproval(article.id)).toBeNull();
  });

  it("supersedes the previous declaration when the writer resubmits", async () => {
    const { adminActor, writerActor } = await scenario();
    const draft = await draftOf(writerActor, "Yeniden Gönderim");

    await transitionArticle(writerActor, draft.id, "in_review", noMeta, await acceptedLicence(writerActor, draft.id));
    const first = await findLiveApproval(draft.id);

    await transitionArticle(adminActor, draft.id, "revision_requested", noMeta, {
      note: "Girişi kısaltın.",
    });
    await updateArticleAsWriter(
      writerActor,
      draft.id,
      { title: "Yeniden Gönderim", bodyMarkdown: "İkinci gövde.", category: "Sanat & Edebiyat" },
      noMeta,
    );
    await transitionArticle(writerActor, draft.id, "in_review", noMeta, await acceptedLicence(writerActor, draft.id));

    const second = await findLiveApproval(draft.id);
    expect(second!.id).not.toBe(first!.id);
    expect(second!.acceptedBodyMarkdown).toBe("İkinci gövde.");

    // The first one stays as history rather than being rewritten
    const [old] = await db.select().from(rightsGrants).where(eq(rightsGrants.id, first!.id));
    expect(old!.status).toBe("revoked");
    expect(old!.acceptedBodyMarkdown).toBe("İlk gövde.");
  });

  it("carries the work through to scheduling without a second approval step", async () => {
    const { adminActor, writerActor } = await scenario();
    const draft = await draftOf(writerActor, "Zincir");

    await transitionArticle(writerActor, draft.id, "in_review", noMeta, await acceptedLicence(writerActor, draft.id));
    await transitionArticle(adminActor, draft.id, "pending_admin_approval", noMeta, {});
    await transitionArticle(adminActor, draft.id, "ready_for_publishing", noMeta, {});
    const accepted = await transitionArticle(adminActor, draft.id, "accepted", noMeta, {});

    expect(accepted.status).toBe("awaiting_rights");
    expect((await findLiveApproval(draft.id))?.status).toBe("signed");

    const scheduled = await transitionArticle(adminActor, draft.id, "scheduled", noMeta, {
      scheduledAt: new Date(Date.now() + 86_400_000),
    });
    expect(scheduled.status).toBe("scheduled");
  });

  it("lets the admin publish or schedule straight from the queue (D-397)", async () => {
    const { adminActor, writerActor } = await scenario();
    const now = await draftOf(writerActor, "Hemen");
    const later = await draftOf(writerActor, "Sonra");
    for (const draft of [now, later]) {
      await transitionArticle(writerActor, draft.id, "in_review", noMeta, await acceptedLicence(writerActor, draft.id));
      await transitionArticle(adminActor, draft.id, "pending_admin_approval", noMeta, {});
      await transitionArticle(adminActor, draft.id, "ready_for_publishing", noMeta, {});
    }

    const published = await transitionArticle(adminActor, now.id, "published", noMeta, {});
    expect(published.status).toBe("published");
    expect(published.publishedAt).not.toBeNull();

    const at = new Date(Date.now() + 86_400_000);
    const scheduled = await transitionArticle(adminActor, later.id, "scheduled", noMeta, { scheduledAt: at });
    expect(scheduled.status).toBe("scheduled");
    expect(scheduled.scheduledAt?.getTime()).toBe(at.getTime());
  });

  it("still keeps the queue's direct publish to the admin (D-397)", async () => {
    const { writerActor } = await scenario();
    const draft = await draftOf(writerActor, "Yetki");
    await transitionArticle(writerActor, draft.id, "in_review", noMeta, await acceptedLicence(writerActor, draft.id));
    const editor = actorOf(await createUser({ role: "editor" }));
    await db.update(users).set({ isMainEditor: true }).where(eq(users.id, editor.id));
    await transitionArticle(editor, draft.id, "pending_admin_approval", noMeta, {});
    await transitionArticle(editor, draft.id, "ready_for_publishing", noMeta, {});

    const refused = await transitionArticle(editor, draft.id, "published", noMeta, {}).then(
      () => null,
      (error: unknown) => error,
    );
    expect(isAppError(refused) && refused.status).toBe(403);
  });
});

describe("a new contract version", () => {
  it("does not inherit the old acceptance", async () => {
    const { adminActor, writer } = await scenario();
    expect(await hasAcceptedCurrentAgreement(writer.id)).toBe(true);

    // The template file has not changed, so a second version is seeded directly
    const body = "Surum 2 metni: ayni kosullar, yeni surum.";
    const [next] = await db
      .insert(agreementVersions)
      .values({ version: 2, title: "Yazar Sözleşmesi", bodyMarkdown: body, bodyHash: hashDocument(body) })
      .returning();
    await publishAgreementVersion(adminActor, next!.id, noMeta);

    expect(await hasAcceptedCurrentAgreement(writer.id)).toBe(false);

    const draft = await draftOf(actorOf({ ...writer, writerStatus: "active" }), "Yeni Sürüm");
    const error = await captureError(
      transitionArticle(
        actorOf({ ...writer, writerStatus: "active" }),
        draft.id,
        "in_review",
        noMeta,
        {},
      ),
    );
    expect(error?.status).toBe(409);
  });
});

describe("works submitted before the contract was accepted", () => {
  it("lists them, leaves drafts out, and confirms each one separately", async () => {
    const { adminActor, writer } = await scenario({ accept: false });
    const writerActor = actorOf({ ...writer, writerStatus: "active" }) as Actor;

    // Submitted by an editor while no acceptance existed, so nothing covers them
    const first = await createArticle(
      adminActor,
      { issueId: await testIssueId(), title: "Eski Bir", bodyMarkdown: "Bir.", authorId: writer.id },
      noMeta,
    );
    const second = await createArticle(
      adminActor,
      { issueId: await testIssueId(), title: "Eski İki", bodyMarkdown: "İki.", authorId: writer.id },
      noMeta,
    );
    await transitionArticle(adminActor, first.id, "in_review", noMeta, await acceptedLicence(adminActor, first.id));
    await transitionArticle(adminActor, second.id, "in_review", noMeta, await acceptedLicence(adminActor, second.id));
    const stillDraft = await draftOf(writerActor, "Taslak Kalan");

    // Accepting the contract on its own covers none of them
    await acceptCurrentContract(writer);
    expect(await findLiveApproval(first.id)).toBeNull();

    const uncovered = await listUncoveredSubmissions(writerActor);
    expect(uncovered.map((row) => row.title)).toEqual(["Eski Bir", "Eski İki"]);
    expect(uncovered.map((row) => row.id)).not.toContain(stillDraft.id);

    expect(await confirmUncoveredSubmissions(writerActor, noMeta)).toBe(2);

    const firstGrant = await findLiveApproval(first.id);
    const secondGrant = await findLiveApproval(second.id);
    expect(firstGrant?.status).toBe("signed");
    expect(firstGrant?.acceptedBodyMarkdown).toBe("Bir.");
    expect(secondGrant?.acceptedBodyMarkdown).toBe("İki.");
    expect(await listUncoveredSubmissions(writerActor)).toEqual([]);
  });

  it("refuses the bulk confirmation before the contract is accepted", async () => {
    const { adminActor, writer } = await scenario({ accept: false });
    const article = await createArticle(
      adminActor,
      { issueId: await testIssueId(), title: "Teyitsiz", bodyMarkdown: "Gövde.", authorId: writer.id },
      noMeta,
    );
    await transitionArticle(adminActor, article.id, "in_review", noMeta, await acceptedLicence(adminActor, article.id));

    const error = await captureError(
      confirmUncoveredSubmissions(actorOf({ ...writer, writerStatus: "active" }), noMeta),
    );
    expect(error?.status).toBe(409);
    expect(await findLiveApproval(article.id)).toBeNull();
  });
});

describe("submitting from the edit form (D-360)", () => {
  it("saves the text on screen and declares that text, not the last stored one", async () => {
    const { writerActor } = await scenario();
    const draft = await draftOf(writerActor, "Kaydetmeden Gönderim", "Kayıtlı gövde.");

    // The licence box draws its form from the text on screen, not the stored one (D-387)
    const { licence } = await acceptedLicence(writerActor, draft.id, {}, { title: "Kaydetmeden Gönderim", bodyMarkdown: "Ekrandaki gövde." });
    const sent = await saveAndSubmitArticleAsWriter(
      writerActor,
      draft.id,
      { title: "Kaydetmeden Gönderim", bodyMarkdown: "Ekrandaki gövde.", category: "Sanat & Edebiyat" },
      noMeta,
      licence,
    );

    expect(sent.status).toBe("in_review");
    expect(sent.bodyMarkdown).toBe("Ekrandaki gövde.");
    const grant = await findLiveApproval(draft.id);
    expect(grant?.acceptedBodyMarkdown).toBe("Ekrandaki gövde.");
    expect(grant?.formTextHash).toBe(articleHash("Ekrandaki gövde."));
  });

  it("keeps the saved text when the submission itself is refused", async () => {
    const { writerActor } = await scenario({ accept: false });
    const draft = await draftOf(writerActor, "Reddedilen Gönderim", "Kayıtlı gövde.");

    const error = await captureError(
      saveAndSubmitArticleAsWriter(
        writerActor,
        draft.id,
        { title: "Reddedilen Gönderim", bodyMarkdown: "Yeni yazılan gövde.", category: "Sanat & Edebiyat" },
        noMeta,
      ),
    );
    // The refusal keeps its status and says the text was saved
    expect(error?.status).toBe(409);
    expect(error?.message).toContain("Yazı kaydedildi");
    expect(error?.message).toContain("yazar sözleşmesini kabul");

    const [row] = await db.select().from(articles).where(eq(articles.id, draft.id));
    expect(row!.status).toBe("draft");
    expect(row!.bodyMarkdown).toBe("Yeni yazılan gövde.");
    const versions = await db.select().from(articleVersions).where(eq(articleVersions.articleId, draft.id));
    expect(versions.some((version) => version.bodyMarkdown === "Yeni yazılan gövde.")).toBe(true);
    expect(await findLiveApproval(draft.id)).toBeNull();
  });

  it("sends nothing when the save is refused", async () => {
    const { writerActor } = await scenario();
    const draft = await draftOf(writerActor, "Geçersiz Kayıt", "Kayıtlı gövde.");

    const error = await captureError(
      saveAndSubmitArticleAsWriter(
        writerActor,
        draft.id,
        { title: "Geçersiz Kayıt", bodyMarkdown: "Yeni gövde.", category: "Tanımsız Alan" },
        noMeta,
      ),
    );
    expect(error?.status).toBe(400);
    expect(error?.message).not.toContain("Yazı kaydedildi");

    const [row] = await db.select().from(articles).where(eq(articles.id, draft.id));
    expect(row!.status).toBe("draft");
    expect(row!.bodyMarkdown).toBe("Kayıtlı gövde.");
    expect(await findLiveApproval(draft.id)).toBeNull();
  });
});
