"use server";

/**
 * Editor panel actions.
 *
 * Each one re-checks the role before touching a service, so a hand-crafted
 * POST is refused even though the menu is hidden. The review/media actions are
 * open to every editor; the issue, announcement, approval-reminder and writer
 * application actions belong to the admin-only editor routes (D-059) and
 * demand the admin role.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  addComment,
  createArticle,
  resolveComment,
  setPlagiarismStatus,
  transitionArticle,
  updateArticle,
  assignReviewEditor,
} from "@/services/articles";
import { createIssue, reorderArticles, setIssueStatus, updateIssue } from "@/services/issues";
import { queueIssuePublishedMail } from "@/services/issue-published-mail";
import {
  linkIssueArticles,
  publishIssueArticlesNow,
  scheduleIssueArticlesDaily,
  type PublishReport,
} from "@/services/issue-articles";
import { attachMediaToArticle, detachMediaFromArticle, updateMediaLicense, uploadMedia } from "@/services/media";
import {
  createAnnouncement,
  deleteAnnouncement,
  publishAnnouncement,
  updateAnnouncement,
} from "@/services/announcements";
import { assignArticleProfile } from "@/services/article-profiles";
import { editorDecideApplication } from "@/services/writer-applications";
import { requestMetadata, requireRole } from "@/lib/auth/session";
import { assertCsrfFromForm } from "@/lib/csrf";
import {
  checkbox,
  listField,
  numberField,
  optionalText,
  runAction,
  text,
  type ActionState,
} from "@/lib/action";
import { badRequest } from "@/lib/errors";
import { parseTurkeyLocalDateTime } from "@/lib/utils";
import { parsePeriod } from "@/lib/issue-periods";
import { decideTopicProposal, reopenRejectedTopic } from "@/services/topics";
import { setActiveIssue } from "@/services/active-issue";
import { grantIssueArea, revokeIssueArea } from "@/services/issue-area-grants";
import type { LicenseType } from "@/db/schema";

/* ------------------------------------------------------------------ */
/* Articles                                                            */
/* ------------------------------------------------------------------ */

export async function createArticleAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let destination: string | null = null;

  const result = await runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("editor");
    const meta = await requestMetadata();

    const article = await createArticle(
      { ...user },
      {
        title: text(formData, "title"),
        summary: optionalText(formData, "summary"),
        bodyMarkdown: text(formData, "bodyMarkdown"),
        authorId: optionalText(formData, "authorId"),
        issueId: optionalText(formData, "issueId"),
        category: optionalText(formData, "category"),
        dueDate: optionalText(formData, "dueDate"),
      },
      meta,
    );

    destination = `/editor/articles/${article.id}`;
  });

  if (destination) redirect(destination);
  return result;
}

export async function updateArticleAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("editor");
    const meta = await requestMetadata();

    const articleId = text(formData, "articleId");
    await updateArticle(
      { ...user },
      articleId,
      {
        title: text(formData, "title"),
        summary: optionalText(formData, "summary"),
        bodyMarkdown: text(formData, "bodyMarkdown"),
        referencesMarkdown: text(formData, "referencesMarkdown"),
        authorId: optionalText(formData, "authorId"),
        issueId: optionalText(formData, "issueId"),
        category: optionalText(formData, "category"),
        dueDate: optionalText(formData, "dueDate"),
        changeNote: optionalText(formData, "changeNote"),
        changeKind: text(formData, "changeKind") === "content_change"
          ? "content_change"
          : "correction",
        expectedUpdatedAt: optionalText(formData, "expectedUpdatedAt"),
      },
      meta,
    );

    revalidatePath(`/editor/articles/${articleId}`);
    return { success: "Makale kaydedildi." };
  });
}

export async function transitionArticleAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("editor");
    const meta = await requestMetadata();

    const articleId = text(formData, "articleId");
    // The target status goes to the service unparsed; it validates it (D-070)
    const target = text(formData, "status");
    const scheduledAtRaw = optionalText(formData, "scheduledAt");
    // The field has no zone; the editor means Turkey's time (D-257)
    const scheduledAt = scheduledAtRaw ? parseTurkeyLocalDateTime(scheduledAtRaw) : null;
    if (scheduledAtRaw && !scheduledAt) {
      throw badRequest("Yayın zamanı okunamadı.", { scheduledAt: ["Yayın zamanı okunamadı."] });
    }

    await transitionArticle({ ...user }, articleId, target, meta, {
      withdrawnReason: optionalText(formData, "withdrawnReason") ?? undefined,
      scheduledAt,
      note: optionalText(formData, "note") ?? undefined,
    });

    revalidatePath(`/editor/articles/${articleId}`);
    revalidatePath("/editor/articles");
    return { success: "Durum güncellendi." };
  });
}

export async function addCommentAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("editor");
    const meta = await requestMetadata();

    const articleId = text(formData, "articleId");
    await addComment({ ...user }, articleId, text(formData, "body"), meta);

    revalidatePath(`/editor/articles/${articleId}`);
    return { success: "Not eklendi." };
  });
}

export async function resolveCommentAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("editor");

    await resolveComment({ ...user }, text(formData, "commentId"));
    revalidatePath(`/editor/articles/${text(formData, "articleId")}`);
    return { success: "Not çözüldü olarak işaretlendi." };
  });
}

export async function setPlagiarismAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("editor");
    const meta = await requestMetadata();

    const articleId = text(formData, "articleId");
    await setPlagiarismStatus(
      { ...user },
      articleId,
      text(formData, "status") as "not_run" | "clean" | "flagged",
      optionalText(formData, "note"),
      meta,
    );

    revalidatePath(`/editor/articles/${articleId}`);
    return { success: "İntihal durumu güncellendi." };
  });
}

/* ------------------------------------------------------------------ */
/* Issues                                                              */
/* ------------------------------------------------------------------ */

/**
 * The two windows from the issue form, typed in Turkey's time (D-261). The
 * service checks them again, and so does the database.
 */
function issueWindows(formData: FormData) {
  const topic = parsePeriod(
    { opens: optionalText(formData, "topicOpensAt"), closes: optionalText(formData, "topicClosesAt") },
    "Konu belirleme",
  );
  if (!topic.ok) throw badRequest(topic.message, { topicOpensAt: [topic.message] });
  const submission = parsePeriod(
    { opens: optionalText(formData, "submissionOpensAt"), closes: optionalText(formData, "submissionClosesAt") },
    "Yazı kabulü",
  );
  if (!submission.ok) throw badRequest(submission.message, { submissionOpensAt: [submission.message] });
  return {
    topicOpensAt: topic.period.opensAt,
    topicClosesAt: topic.period.closesAt,
    submissionOpensAt: submission.period.opensAt,
    submissionClosesAt: submission.period.closesAt,
  };
}

export async function createIssueAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("admin");
    const meta = await requestMetadata();

    const number = numberField(formData, "number");
    if (number === null) throw badRequest("Sayı numarası gerekli.");

    await createIssue(
      { ...user },
      {
        number,
        title: text(formData, "title"),
        theme: optionalText(formData, "theme"),
        blurb: optionalText(formData, "blurb"),
        coverMediaId: optionalText(formData, "coverMediaId"),
        plannedPublishDate: optionalText(formData, "plannedPublishDate"),
        ...issueWindows(formData),
      },
      meta,
    );

    revalidatePath("/editor/issues");
    return { success: "Sayı oluşturuldu." };
  });
}

export async function updateIssueAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("admin");
    const meta = await requestMetadata();

    const number = numberField(formData, "number");
    if (number === null) throw badRequest("Sayı numarası gerekli.");

    await updateIssue(
      { ...user },
      text(formData, "issueId"),
      {
        number,
        title: text(formData, "title"),
        theme: optionalText(formData, "theme"),
        blurb: optionalText(formData, "blurb"),
        coverMediaId: optionalText(formData, "coverMediaId"),
        plannedPublishDate: optionalText(formData, "plannedPublishDate"),
        ...issueWindows(formData),
      },
      meta,
    );

    revalidatePath("/editor/issues");
    return { success: "Sayı güncellendi." };
  });
}

export async function setIssueStatusAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("admin");
    const meta = await requestMetadata();

    await setIssueStatus(
      { ...user },
      text(formData, "issueId"),
      // Checked against the issue states in the service (D-316)
      text(formData, "status"),
      meta,
    );

    revalidatePath("/editor/issues");
    return { success: "Sayı durumu güncellendi." };
  });
}

/** Queues the "issue is out" mail to every active member (D-398). */
export async function queueIssuePublishedMailAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("admin");
    const meta = await requestMetadata();

    const { queued, recipients } = await queueIssuePublishedMail({ ...user }, text(formData, "issueId"), meta);

    revalidatePath("/admin/mail");
    return {
      success:
        queued === recipients
          ? `Duyuru e-postası ${queued} kişi için kuyruğa alındı; gönderim arka planda sürüyor (Yönetim → E-posta).`
          : `${queued} yeni kişi için kuyruğa alındı; ${recipients - queued} kişiye daha önce gönderilmişti.`,
    };
  });
}

/** What a bulk run did, in one line plus the articles a guard stopped (D-401). */
function publishSummary(report: PublishReport, verb: string): string {
  const head = `${report.done.length} yazı ${verb}.`;
  if (report.refused.length === 0) return head;
  const reasons = report.refused.map((row) => `${row.title}: ${row.reason}`).join(" · ");
  return `${head} ${report.refused.length} yazı alınamadı — ${reasons}`;
}

export async function linkIssueArticlesAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("admin");
    const report = await linkIssueArticles({ ...user }, text(formData, "issueId"), await requestMetadata());
    revalidatePath("/editor/issues");
    const notes = [
      report.unmatched.length ? `Sayfası bulunamayan: ${report.unmatched.join(", ")}.` : "",
      report.ambiguous.length ? `Aynı başlıklı birden çok yazı: ${report.ambiguous.join(", ")}.` : "",
    ].filter(Boolean);
    return {
      success: [`${report.linked} sayfa yazısına bağlandı, ${report.transcripts} sayfaya metin katmanı eklendi.`, ...notes].join(" "),
    };
  });
}

export async function publishIssueArticlesAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("admin");
    const report = await publishIssueArticlesNow({ ...user }, text(formData, "issueId"), await requestMetadata());
    revalidatePath("/editor/issues");
    return { success: publishSummary(report, "yayımlandı") };
  });
}

export async function scheduleIssueArticlesAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("admin");
    const report = await scheduleIssueArticlesDaily(
      { ...user },
      text(formData, "issueId"),
      text(formData, "firstDay"),
      await requestMetadata(),
    );
    revalidatePath("/editor/issues");
    const range = report.done.length ? ` (${report.done[0]!.day} – ${report.done[report.done.length - 1]!.day})` : "";
    return { success: publishSummary(report, `günde bir olarak zamanlandı${range}`) };
  });
}

export async function reorderIssueArticlesAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("admin");
    const meta = await requestMetadata();

    const issueId = text(formData, "issueId");
    // The client sends the whole order as one comma separated list
    await reorderArticles({ ...user }, issueId, listField(formData, "order"), meta);

    revalidatePath("/editor/issues");
    return { success: "Sıralama kaydedildi." };
  });
}

/* ------------------------------------------------------------------ */
/* Media                                                               */
/* ------------------------------------------------------------------ */

export async function uploadMediaAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("editor");
    const meta = await requestMetadata();

    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) throw badRequest("Dosya seçilmedi.");

    await uploadMedia(
      { ...user },
      {
        buffer: Buffer.from(await file.arrayBuffer()),
        fileName: file.name,
        declaredMime: file.type,
        license: {
          licenseType: text(formData, "licenseType") as LicenseType,
          licenseSource: optionalText(formData, "licenseSource"),
          altText: optionalText(formData, "altText"),
        },
      },
      meta,
    );

    revalidatePath("/editor/media");
    return { success: "Görsel yüklendi." };
  });
}

export async function updateMediaLicenseAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("editor");
    const meta = await requestMetadata();

    await updateMediaLicense(
      { ...user },
      text(formData, "mediaId"),
      {
        // Validated by the service's schema, not trusted as a cast (D-248)
        licenseType: text(formData, "licenseType"),
        licenseSource: optionalText(formData, "licenseSource"),
        altText: optionalText(formData, "altText"),
      },
      meta,
    );

    revalidatePath("/editor/media");
    return { success: "Lisans bilgisi güncellendi." };
  });
}

export async function attachMediaAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("editor");

    const articleId = text(formData, "articleId");
    await attachMediaToArticle({ ...user }, articleId, text(formData, "mediaId"));

    revalidatePath(`/editor/articles/${articleId}`);
    return { success: "Görsel makaleye eklendi." };
  });
}

export async function detachMediaAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("editor");

    const articleId = text(formData, "articleId");
    await detachMediaFromArticle({ ...user }, articleId, text(formData, "mediaId"));

    revalidatePath(`/editor/articles/${articleId}`);
    return { success: "Görsel makaleden çıkarıldı." };
  });
}

/* ------------------------------------------------------------------ */
/* Announcements and rights                                            */
/* ------------------------------------------------------------------ */

export async function createAnnouncementAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("editor");
    const meta = await requestMetadata();

    await createAnnouncement(
      { ...user },
      {
        title: text(formData, "title"),
        bodyMarkdown: text(formData, "bodyMarkdown"),
        audience: text(formData, "audience") as "writers" | "editors" | "all_staff",
        severity: (text(formData, "severity") || "info") as "info" | "important" | "critical",
        requiresAcknowledgement: checkbox(formData, "requiresAcknowledgement"),
        pinned: checkbox(formData, "pinned"),
      },
      meta,
    );

    revalidatePath("/editor/announcements");
    return { success: "Duyuru taslağı oluşturuldu." };
  });
}

export async function publishAnnouncementAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("editor");
    const meta = await requestMetadata();

    await publishAnnouncement({ ...user }, text(formData, "announcementId"), meta);

    revalidatePath("/editor/announcements");
    return { success: "Duyuru yayınlandı." };
  });
}

export async function updateAnnouncementAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    // The service decides who may: the admins and the main editor (D-414)
    const { user } = await requireRole("editor");
    const meta = await requestMetadata();

    await updateAnnouncement(
      { ...user },
      text(formData, "announcementId"),
      {
        title: text(formData, "title"),
        bodyMarkdown: text(formData, "bodyMarkdown"),
        audience: text(formData, "audience") as "writers" | "editors" | "all_staff",
        severity: (text(formData, "severity") || "info") as "info" | "important" | "critical",
        requiresAcknowledgement: checkbox(formData, "requiresAcknowledgement"),
        pinned: checkbox(formData, "pinned"),
      },
      meta,
    );

    revalidatePath("/editor/announcements");
    return { success: "Duyuru güncellendi." };
  });
}

export async function deleteAnnouncementAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("editor");
    const meta = await requestMetadata();

    await deleteAnnouncement({ ...user }, text(formData, "announcementId"), meta);

    revalidatePath("/editor/announcements");
    return { success: "Duyuru silindi." };
  });
}

/* ------------------------------------------------------------------ */
/* Writer applications (stage one)                                     */
/* ------------------------------------------------------------------ */

export async function editorApproveApplicationAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("admin");
    const meta = await requestMetadata();

    await editorDecideApplication(
      { ...user },
      text(formData, "applicationId"),
      "approve",
      optionalText(formData, "note"),
      meta,
    );

    revalidatePath("/editor/applications");
    revalidatePath("/admin/users/[id]", "page");
    return { success: "Başvuru onaylandı; yönetim onayına gönderildi." };
  });
}

export async function editorRejectApplicationAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("admin");
    const meta = await requestMetadata();

    await editorDecideApplication(
      { ...user },
      text(formData, "applicationId"),
      "reject",
      text(formData, "note"),
      meta,
    );

    revalidatePath("/editor/applications");
    revalidatePath("/admin/users/[id]", "page");
    return { success: "Başvuru reddedildi." };
  });
}

/* ------------------------------------------------------------------ */
/* Topic proposals (D-261)                                             */
/* ------------------------------------------------------------------ */

export async function reopenTopicAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("admin");
    const meta = await requestMetadata();
    await reopenRejectedTopic(
      { ...user },
      text(formData, "proposalId"),
      { note: optionalText(formData, "note"), expectedVersion: numberField(formData, "version") ?? 0 },
      meta,
    );
    revalidatePath("/editor/topics");
    revalidatePath("/admin");
    return { success: "Konu yeniden açıldı ve kabul edildi; yazara bildirildi." };
  });
}

export async function decideTopicAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    // The role check here is only the door; who may decide is the service's
    // `canReviewTopicProposals` (main editor or admin)
    const { user } = await requireRole("editor");
    const meta = await requestMetadata();

    const decision = text(formData, "decision");
    await decideTopicProposal(
      { ...user },
      text(formData, "proposalId"),
      {
        decision,
        note: optionalText(formData, "note"),
        expectedVersion: numberField(formData, "version") ?? 0,
      },
      meta,
    );

    revalidatePath("/editor/topics");
    revalidatePath("/admin");
    return {
      success:
        decision === "accept"
          ? "Konu kabul edildi."
          : decision === "revision"
            ? "Yazardan değişiklik istendi."
            : "Konu reddedildi.",
    };
  });
}

/** The admin makes an open issue the active one (D-330). */
export async function setActiveIssueAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("admin");
    const issue = await setActiveIssue({ ...user }, text(formData, "issueId"), await requestMetadata());
    revalidatePath("/editor/issues");
    return { success: `Aktif sayı artık Sayı ${issue.number}.` };
  });
}

/**
 * A temporary area from the editor panel (D-306, D-330). The editor role is
 * the first gate; the service lets only the main editor and the admins on.
 */
export async function grantTemporaryAreaAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("editor");
    await grantIssueArea(
      { ...user },
      { issueId: text(formData, "issueId"), userId: text(formData, "userId"), areaId: text(formData, "areaId") },
      await requestMetadata(),
    );
    revalidatePath("/editor/gecici-alan");
    return { success: "Geçici alan verildi; yazara e-posta gönderildi." };
  });
}

export async function revokeTemporaryAreaAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("editor");
    await revokeIssueArea({ ...user }, text(formData, "grantId"), await requestMetadata());
    revalidatePath("/editor/gecici-alan");
    return { success: "Geçici alan geri alındı." };
  });
}

/** An admin or the main editor sends an article to another editor, or gives it back (D-376). */
export async function assignReviewEditorAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("editor");

    const articleId = text(formData, "articleId");
    const editorId = optionalText(formData, "editorId");
    await assignReviewEditor({ ...user }, articleId, editorId, await requestMetadata());

    revalidatePath(`/editor/articles/${articleId}`);
    revalidatePath("/editor/articles");
    return { success: editorId ? "Yazı seçtiğiniz editöre gönderildi." : "Yazı kategori editörüne geri verildi." };
  });
}

/** Shows a published article on a member's profile, or clears it (D-402). Admins only. */
export async function assignArticleProfileAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return runAction(async () => {
    await assertCsrfFromForm(formData);
    const { user } = await requireRole("admin");

    const articleId = text(formData, "articleId");
    const result = await assignArticleProfile({ ...user }, articleId, optionalText(formData, "username"), await requestMetadata());

    revalidatePath(`/editor/articles/${articleId}`);
    return { success: result.username ? `Yazı @${result.username} profiline atandı.` : "Profil ataması kaldırıldı." };
  });
}
