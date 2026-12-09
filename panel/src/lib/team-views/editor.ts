/** The editor panel's pages as data (D-409); each mirrors the page named in its comment. */
import "server-only";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { articleStatusEnum, users, type ArticleStatus } from "@/db/schema";
import { canContactTeam, canReassignReviewEditor, canReviewTopicProposals, REASSIGNABLE_STATUSES } from "@/lib/auth/rbac";
import { isIssueClosed, pickListIssue } from "@/lib/active-issue";
import { editorForArticle } from "@/lib/article-editor";
import { countWords } from "@/lib/word-count";
import { forbidden, notFound } from "@/lib/errors";
import {
  allowedTargetsForActor,
  assertCanReadArticle,
  countArticlesByCategory,
  countArticlesByStatus,
  findArticleById,
  listArticles,
  listArticleVersions,
  listComments,
  listReviewEditors,
  NO_CATEGORY,
  parseArticleSort,
} from "@/services/articles";
import { listIssues } from "@/services/issues";
import { getActiveIssue } from "@/services/active-issue";
import { listArticleHistory } from "@/services/article-history";
import { articleProfileOf } from "@/services/article-profiles";
import { isArticleWithoutTopic, listIssueCalendar, listTopicProposals } from "@/services/topics";
import { allMediaLicensed, articlesUsingMedia, listMedia, MAX_IMAGE_BYTES, MAX_PDF_BYTES } from "@/services/media";
import { getEditorAssignment, getMainEditor, listEditorAreasWithHolders, listMainEditors } from "@/services/editor-categories";
import { announceOpenedSubmissionWindowsSoon } from "@/services/issue-mail";
import { listTeamContacts } from "@/services/team-contacts";
import {
  listIssueAreaGrantsForIssue,
  listLiveAreas,
  listTemporaryAreaCandidates,
  mayManageIssueAreaGrants,
} from "@/services/issue-area-grants";
import { listApplicationsByStatus } from "@/services/writer-applications";
import { mailQueueOverview, MAIL_JOB_RETENTION_DAYS, mayManageMailQueue, pendingMailDrafts, type MailQueueFilter } from "@/services/mail-queue";
import { listAllAnnouncements, mayManageAnnouncements, readReport } from "@/services/announcements";
import { adminWithinEditor, panel, param, periodsOf, requiredParam, type TeamView } from "./core";

const PAGE_SIZE = 50;

function issueOption(issue: { id: string; number: number; title: string | null; status: string }) {
  return { id: issue.id, number: issue.number, title: issue.title, status: issue.status, closed: isIssueClosed(issue as never) };
}

/** /editor — the queues of the editor's role, counted for one issue (D-330). */
export const editorOverview: TeamView = async (c) => {
  const user = panel(c, "editor");
  await announceOpenedSubmissionWindowsSoon();
  const actor = { ...user };
  const isAdmin = user.role === "admin";
  const assignment = isAdmin ? null : await getEditorAssignment(user.id);
  const noMainEditor = isAdmin && (await listMainEditors()).length === 0;
  const queues: { status: ArticleStatus; label: string }[] = isAdmin
    ? [
        ...(noMainEditor ? [{ status: "in_review" as const, label: "Kategori onayı bekliyor" }] : []),
        { status: "pending_admin_approval", label: "Ana editör onayı bekliyor" },
        { status: "ready_for_publishing", label: "Yayın kuyruğu" },
        { status: "awaiting_rights", label: "Devir formu bekleniyor" },
        { status: "scheduled", label: "Yayına planlandı" },
      ]
    : assignment?.isMainEditor
      ? [
          { status: "in_review", label: "Kategori onayı bekliyor" },
          { status: "pending_admin_approval", label: "Ana editör onayı bekliyor" },
          { status: "revision_requested", label: "Revizyon bekleniyor" },
        ]
      : [
          { status: "in_review", label: "Alanınıza düşen incelemeler" },
          { status: "revision_requested", label: "Revizyon bekleniyor" },
        ];
  const now = new Date();
  const [issueRows, activeIssue] = await Promise.all([listIssues(actor), getActiveIssue()]);
  const selected = pickListIssue(issueRows, param(c, "issueId") ?? undefined, activeIssue?.id ?? null);
  const [counts, calendar] = await Promise.all([
    selected ? countArticlesByStatus(actor, { issueId: selected.id }) : Promise.resolve(new Map<ArticleStatus, number>()),
    listIssueCalendar(actor, now),
  ]);
  return {
    isAdmin,
    isMainEditor: assignment?.isMainEditor ?? false,
    areas: assignment?.assignedAreas ?? [],
    issues: issueRows.map(issueOption),
    selectedIssueId: selected?.id ?? null,
    queues: queues.map((queue) => ({ ...queue, count: counts.get(queue.status) ?? 0 })),
    calendar: calendar.map((issue) => ({ id: issue.id, number: issue.number, title: issue.title, periods: periodsOf(issue, now) })),
  };
};

/** /editor/articles?issueId=&status=&authorId=&category=&q=&sort=&page= */
export const editorArticles: TeamView = async (c) => {
  const user = panel(c, "editor");
  const actor = { ...user };
  const rawStatus = param(c, "status");
  const status = articleStatusEnum.enumValues.includes(rawStatus as ArticleStatus) ? (rawStatus as ArticleStatus) : undefined;
  const [issueRows, activeIssue] = await Promise.all([listIssues(actor), getActiveIssue()]);
  const selected = pickListIssue(issueRows, param(c, "issueId") ?? undefined, activeIssue?.id ?? null);
  const sort = parseArticleSort(param(c, "sort"));
  const q = param(c, "q") ?? undefined;
  const page = Math.max(1, Number.parseInt(param(c, "page") ?? "1", 10) || 1);
  const scopeFilters = { issueId: selected?.id ?? "", authorId: param(c, "authorId") ?? undefined, q };
  const categories = selected ? await countArticlesByCategory(actor, scopeFilters) : [];
  const wanted = param(c, "category");
  const category = categories.some((row) => (row.category ?? NO_CATEGORY) === wanted) ? (wanted ?? undefined) : undefined;
  const listFilters = { ...scopeFilters, category };
  const [list, statusCounts, writers, areas, mainEditor] = await Promise.all([
    selected
      ? listArticles(actor, { ...listFilters, status, sort, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE })
      : Promise.resolve({ items: [], total: 0 }),
    selected ? countArticlesByStatus(actor, listFilters) : Promise.resolve(new Map<ArticleStatus, number>()),
    writerOptions(),
    listEditorAreasWithHolders(),
    getMainEditor(),
  ]);
  return {
    issues: issueRows.map(issueOption),
    selectedIssueId: selected?.id ?? null,
    filters: { status: status ?? null, category: category ?? null, authorId: scopeFilters.authorId ?? null, q: q ?? null, sort },
    categories: categories.map((row) => ({ value: row.category ?? NO_CATEGORY, label: row.category ?? "Kategorisiz", count: row.total })),
    statusCounts: Object.fromEntries(statusCounts),
    writers,
    page,
    pageCount: Math.max(1, Math.ceil(list.total / PAGE_SIZE)),
    total: list.total,
    articles: list.items.map((article) => ({
      ...article,
      editor: editorForArticle(
        {
          ...article,
          reviewEditor:
            article.reviewEditorId && article.reviewEditorName
              ? { id: article.reviewEditorId, displayName: article.reviewEditorName }
              : null,
        },
        areas,
        mainEditor,
      ),
    })),
  };
};

function writerOptions() {
  return db
    .select({ id: users.id, displayName: users.displayName, penName: users.penName })
    .from(users)
    .where(and(inArray(users.role, ["writer", "editor", "admin"]), isNull(users.deletedAt)))
    .orderBy(users.displayName);
}

/** /editor/articles/[id] — the review desk: text, transitions this actor may run, notes, history. */
export const editorArticle: TeamView = async (c) => {
  const user = panel(c, "editor");
  const actor = { ...user };
  const isAdmin = user.role === "admin";
  const article = await findArticleById(requiredParam(c, "id"));
  await assertCanReadArticle(actor, article);
  const targets = await allowedTargetsForActor(actor, article);
  const reassigns = canReassignReviewEditor(actor, await getEditorAssignment(actor.id));
  const [reviewEditors, profileHandle, reviewEditorRows, versions, comments, issueRows, writers, licensed, history, withoutTopic] =
    await Promise.all([
      reassigns ? listReviewEditors(actor) : Promise.resolve([]),
      isAdmin ? articleProfileOf(article.id) : Promise.resolve(null),
      article.reviewEditorId
        ? db.select({ displayName: users.displayName }).from(users).where(eq(users.id, article.reviewEditorId)).limit(1)
        : Promise.resolve([]),
      listArticleVersions(actor, article.id),
      listComments(actor, article.id),
      isAdmin ? listIssues(actor) : Promise.resolve([]),
      writerOptions(),
      allMediaLicensed(article.id),
      listArticleHistory(actor, article.id),
      isArticleWithoutTopic(article),
    ]);
  const lastChange = [...history].reverse().find((step) => step.toStatus !== null);
  const editorRequest =
    article.status === "in_review" && lastChange?.fromStatus === "pending_admin_approval" && lastChange.toStatus === "in_review"
      ? lastChange
      : null;
  const { plagiarismNote: _note, ...rest } = article as typeof article & { plagiarismNote?: unknown };
  return {
    article: { ...rest, words: countWords(article.bodyMarkdown) },
    isAdmin,
    targets,
    canReassign: reassigns && REASSIGNABLE_STATUSES.includes(article.status),
    reviewEditors,
    reviewEditorName: reviewEditorRows[0]?.displayName ?? null,
    profileHandle,
    versions,
    comments,
    issues: issueRows.map(issueOption),
    writers,
    mediaLicensed: licensed,
    history,
    withoutTopic,
    editorRequest,
  };
};

/** /editor/articles/[id]/versions/[version] for an editor. */
export const editorArticleVersion: TeamView = async (c) => {
  const user = panel(c, "editor");
  const { getArticleVersion } = await import("@/services/articles");
  const { article, version, previous } = await getArticleVersion({ ...user }, requiredParam(c, "id"), requiredParam(c, "version"));
  return { article: { id: article.id, title: article.title }, version, previous };
};

/** /editor/topics?sayi=&durum= */
export const editorTopics: TeamView = async (c) => {
  const user = panel(c, "editor");
  const actor = { ...user };
  if (!canReviewTopicProposals(actor, await getEditorAssignment(user.id))) throw forbidden();
  const [issueRows, activeIssue] = await Promise.all([listIssues(actor), getActiveIssue()]);
  const issue = issueRows.find((row) => String(row.number) === param(c, "sayi")) ?? pickListIssue(issueRows, null, activeIssue?.id ?? null);
  const statuses = ["submitted", "revision_requested", "accepted", "rejected"] as const;
  const status = statuses.find((value) => value === param(c, "durum"));
  const proposals = issue ? await listTopicProposals(actor, { issueId: issue.id, status }) : [];
  return {
    issues: issueRows.map(issueOption),
    issue: issue ? { ...issueOption(issue), periods: periodsOf(issue) } : null,
    status: status ?? null,
    proposals,
  };
};

/** /editor/media */
export const editorMedia: TeamView = async (c) => {
  const user = panel(c, "editor");
  const items = await listMedia({ ...user }, 100);
  const usage = await Promise.all(items.map(async (item) => (await articlesUsingMedia(item.id)).length));
  return {
    items: items.map((item, index) => ({ ...item, usedBy: usage[index] })),
    maxImageBytes: MAX_IMAGE_BYTES,
    maxPdfBytes: MAX_PDF_BYTES,
  };
};

/** /editor/team?q= — phone and WhatsApp contacts (D-385). */
export const editorTeam: TeamView = async (c) => {
  const user = panel(c, "editor");
  const actor = { ...user };
  if (!canContactTeam(actor, await getEditorAssignment(user.id))) throw forbidden();
  return { contacts: await listTeamContacts(actor, { query: param(c, "q") ?? undefined }) };
};

/** /editor/gecici-alan?issueId= */
export const editorTemporaryAreas: TeamView = async (c) => {
  const user = panel(c, "editor");
  const actor = { ...user };
  if (!(await mayManageIssueAreaGrants(actor))) throw notFound();
  const [issueRows, activeIssue] = await Promise.all([listIssues(actor), getActiveIssue()]);
  const selected = pickListIssue(issueRows, param(c, "issueId") ?? undefined, activeIssue?.id ?? null);
  const [grants, candidates, areas] = await Promise.all([
    selected ? listIssueAreaGrantsForIssue(actor, selected.id) : Promise.resolve([]),
    listTemporaryAreaCandidates(actor),
    listLiveAreas(actor),
  ]);
  return { issues: issueRows.map(issueOption), selectedIssueId: selected?.id ?? null, grants, candidates, areas };
};

/** /editor/applications — admins only. */
export const editorApplications: TeamView = async (c) => {
  const user = adminWithinEditor(c);
  return { applications: await listApplicationsByStatus({ ...user }, ["submitted"], 100) };
};

/** /editor/mail and /admin/mail?filter= */
export const mailQueue: TeamView = async (c) => {
  const user = panel(c, "editor");
  if (!(await mayManageMailQueue({ ...user }))) throw notFound();
  const filters: MailQueueFilter[] = ["attention", "sent", "all"];
  const filter = filters.find((value) => value === param(c, "filter")) ?? "attention";
  const [overview, drafts] = await Promise.all([mailQueueOverview({ ...user }, filter), pendingMailDrafts({ ...user })]);
  return { filter, overview, drafts, retentionDays: MAIL_JOB_RETENTION_DAYS };
};

/**
 * Every announcement for anyone in the editor panel (D-413), as on
 * /editor/announcements. The admins and the main editor also get each one's
 * read report and `canManage`; the actions check the same rule (D-414).
 */
export const editorAnnouncements: TeamView = async (c) => {
  const user = panel(c, "editor");
  const actor = { ...user };
  const rows = await listAllAnnouncements(actor);
  const canManage = await mayManageAnnouncements(actor);
  if (!canManage) return { announcements: rows, canManage };
  const reports = await Promise.all(rows.map((row) => (row.publishedAt ? readReport(actor, row.id) : Promise.resolve(null))));
  return { announcements: rows.map((row, index) => ({ ...row, report: reports[index] })), canManage };
};
