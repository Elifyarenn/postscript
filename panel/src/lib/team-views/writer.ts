/** The writer panel's pages as data (D-409); each mirrors the page named in its comment. */
import "server-only";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { articleComments, issues, users } from "@/db/schema";
import { canProposeTopics, canWriteInAnyArea, needsAuthorAgreement } from "@/lib/auth/rbac";
import { isIssueClosed, pickListIssue } from "@/lib/active-issue";
import { renderMarkdown } from "@/lib/markdown";
import { countWords } from "@/lib/word-count";
import { ARTICLE_WORD_WARNING, CATEGORY_WORD_LIMIT } from "@/lib/category-budget";
import { writerStage, WRITER_STAGE_TEXT } from "@/lib/topic-stage";
import { notFound } from "@/lib/errors";
import { pendingAcknowledgements, listAnnouncementsFor, markRead } from "@/services/announcements";
import {
  findArticleById,
  getArticleVersion,
  issueIdsWithArticlesBy,
  listArticleVersions,
  listArticlesForWriter,
} from "@/services/articles";
import { listArticleHistory } from "@/services/article-history";
import { getActiveIssue } from "@/services/active-issue";
import { getCurrentAgreement, hasAcceptedCurrentAgreement, renderAgreementForWriter } from "@/services/agreements";
import { announceOpenedSubmissionWindowsSoon } from "@/services/issue-mail";
import { isIssueInProgress, listIssueCalendar, listIssuesOpenWithoutTopic, listWriterIssues, mayResubmit } from "@/services/topics";
import { selectableWriterCategories } from "@/services/editor-categories";
import { temporaryAreasByIssue } from "@/services/issue-area-grants";
import { categoryBudgetForForm } from "@/services/category-budget";
import { listOwnSignedContracts, MAX_SIGNED_CONTRACT_MB } from "@/services/signed-contracts";
import { listOwnContributorDocuments } from "@/services/contributor-documents";
import { listOwnLicenceAcceptances } from "@/services/licence-acceptances";
import { AgreementRenderError } from "@/lib/agreement/render";
import type { SessionUser } from "@/lib/auth/session";
import { panel, periodsOf, requiredParam, param, writerInner, type TeamView, type ViewContext } from "./core";

type WriterIssueEntry = Awaited<ReturnType<typeof listWriterIssues>>[number];

/** One issue's topic state for the writer, with the sentence the web shows under the badge. */
function issueCard(entry: WriterIssueEntry, now: Date) {
  const periods = periodsOf(entry.issue, now);
  const proposal = entry.proposals.at(-1)?.proposal ?? null;
  const article = proposal?.articleId ? entry.articles.find((row) => row.id === proposal.articleId) ?? null : null;
  const stage = writerStage({
    topicState: periods.topic.state,
    submissionState: periods.submission.state,
    proposalStatus: proposal?.status ?? null,
    articleStatus: article?.status ?? null,
  });
  return {
    issue: { id: entry.issue.id, number: entry.issue.number, title: entry.issue.title, status: entry.issue.status },
    periods,
    stage,
    stageText: WRITER_STAGE_TEXT[stage],
    areas: entry.areas,
    openAreas: entry.openAreas,
    canProposeMore: entry.canProposeMore,
    mayResubmit: mayResubmit(entry.issue, now),
    inProgress: isIssueInProgress(entry.issue, now),
    proposals: entry.proposals.map(({ proposal: row, events }) => ({
      id: row.id,
      title: row.title,
      description: row.description,
      category: row.category,
      status: row.status,
      version: row.version,
      editorNote: row.editorNote,
      decidedAt: row.decidedAt,
      submittedAt: row.submittedAt,
      articleId: row.articleId,
      createdAt: row.createdAt,
      events,
    })),
    articles: entry.articles,
  };
}

/** /writer */
export const writerOverview: TeamView = async (c) => {
  const user = panel(c, "writer");
  await announceOpenedSubmissionWindowsSoon();
  const activeIssue = await getActiveIssue();
  const [pending, articles, current, agreementAccepted, entries, calendar] = await Promise.all([
    pendingAcknowledgements({ ...user }),
    activeIssue ? listArticlesForWriter({ ...user }, activeIssue.id) : Promise.resolve([]),
    getCurrentAgreement(),
    hasAcceptedCurrentAgreement(user.id),
    canProposeTopics({ ...user }) ? listWriterIssues({ ...user }) : Promise.resolve([]),
    listIssueCalendar({ ...user }),
  ]);
  const now = new Date();
  return {
    writerStatus: user.writerStatus,
    signsContract: needsAuthorAgreement(user),
    agreement: { currentVersion: current?.version ?? null, accepted: agreementAccepted },
    pendingAnnouncements: pending.map((row) => ({ id: row.id, title: row.title })),
    activeIssue: activeIssue
      ? { id: activeIssue.id, number: activeIssue.number, title: activeIssue.title, periods: periodsOf(activeIssue, now) }
      : null,
    articles,
    issues: entries.filter((entry) => isIssueInProgress(entry.issue, now)).map((entry) => issueCard(entry, now)),
    calendar: calendar.map((issue) => ({ id: issue.id, number: issue.number, title: issue.title, periods: periodsOf(issue, now) })),
  };
};

/** /writer/topics */
export const writerTopics: TeamView = async (c) => {
  const user = await writerInner(c);
  const actor = { ...user };
  if (!canProposeTopics(actor)) return { allowed: false, anyArea: false, running: [], past: [] };
  const entries = await listWriterIssues(actor);
  const now = new Date();
  return {
    allowed: true,
    anyArea: canWriteInAnyArea(actor),
    running: entries.filter((entry) => isIssueInProgress(entry.issue, now)).map((entry) => issueCard(entry, now)),
    past: entries.filter((entry) => !isIssueInProgress(entry.issue, now)).map((entry) => issueCard(entry, now)),
  };
};

/** /writer/articles?issueId= */
export const writerArticles: TeamView = async (c) => {
  const user = await writerInner(c);
  const [ownIssueIds, activeIssue] = await Promise.all([issueIdsWithArticlesBy(user.id), getActiveIssue()]);
  const pickable = [...new Set([...ownIssueIds, ...(activeIssue ? [activeIssue.id] : [])])];
  const issueRows =
    pickable.length > 0
      ? await db
          .select({ id: issues.id, number: issues.number, title: issues.title })
          .from(issues)
          .where(and(inArray(issues.id, pickable), isNull(issues.deletedAt)))
          .orderBy(desc(issues.number))
      : [];
  const selected = pickListIssue(issueRows, param(c, "issueId") ?? undefined, activeIssue?.id ?? null);
  const assigned = selected ? await listArticlesForWriter({ ...user }, selected.id) : [];
  const ids = assigned.map((article) => article.id);
  const comments =
    ids.length > 0
      ? await db
          .select({
            id: articleComments.id,
            articleId: articleComments.articleId,
            body: articleComments.body,
            createdAt: articleComments.createdAt,
            resolvedAt: articleComments.resolvedAt,
            authorName: users.displayName,
          })
          .from(articleComments)
          .leftJoin(users, eq(articleComments.authorId, users.id))
          .where(inArray(articleComments.articleId, ids))
      : [];
  return {
    issues: issueRows,
    selectedIssueId: selected?.id ?? null,
    articles: assigned.map((article) => ({
      ...article,
      editable: article.status === "draft" || article.status === "revision_requested",
      openComments: comments.filter((row) => row.articleId === article.id && row.resolvedAt === null).length,
    })),
  };
};

/** /writer/articles/new — what the new-article form offers. */
export const writerNewArticle: TeamView = async (c) => {
  const user = await writerInner(c);
  const actor = { ...user };
  const anyArea = canWriteInAnyArea(actor);
  const [categories, allEntries, allOpenIssues, temporary, activeIssue] = await Promise.all([
    selectableWriterCategories(actor),
    canProposeTopics(actor) ? listWriterIssues(actor) : Promise.resolve([]),
    listIssuesOpenWithoutTopic(user.id, anyArea),
    temporaryAreasByIssue(user.id),
    getActiveIssue(),
  ]);
  const budget = activeIssue && !anyArea ? await categoryBudgetForForm(activeIssue.id) : null;
  const entries = allEntries.filter(({ issue }) => (anyArea ? !isIssueClosed(issue) : issue.id === activeIssue?.id));
  const openIssues = anyArea ? allOpenIssues : allOpenIssues.filter((issue) => issue.id === activeIssue?.id);
  const issueNumbers = new Map([...entries.map(({ issue }) => issue), ...openIssues].map((issue) => [issue.id, issue.number]));
  const temporaryOptions = [...temporary].flatMap(([issueId, names]) =>
    names.filter((name) => !categories.includes(name)).map((name) => ({ name, issueNumber: issueNumbers.get(issueId) ?? null })),
  );
  // The form's single "target" select: an accepted topic without an article, or an issue without windows
  const topics = entries.flatMap(({ issue, proposals }) =>
    proposals
      .filter(({ proposal }) => proposal.status === "accepted" && !proposal.articleId)
      .map(({ proposal }) => ({
        target: `topic:${proposal.id}`,
        label: `Sayı ${issue.number} · ${proposal.title}`,
        category: proposal.category,
        title: proposal.title,
      })),
  );
  return {
    activeIssue: activeIssue ? { id: activeIssue.id, number: activeIssue.number } : null,
    categories,
    temporaryAreas: temporaryOptions,
    targets: [
      ...topics,
      ...openIssues.map((issue) => ({ target: `issue:${issue.id}`, label: `Sayı ${issue.number} (konusuz)`, category: null, title: null })),
    ],
    budget: budget ? { ...budget, limit: CATEGORY_WORD_LIMIT, articleWarning: ARTICLE_WORD_WARNING } : null,
  };
};

/** /writer/articles/[id] */
export const writerArticle: TeamView = async (c) => {
  const user = await writerInner(c);
  const id = requiredParam(c, "id");
  const article = await findArticleById(id);
  if (article.authorId !== user.id) throw notFound();
  const editable = article.status === "draft" || article.status === "revision_requested";
  const [categories, versions, notes, history] = await Promise.all([
    editable ? selectableWriterCategories({ ...user }, article.issueId) : Promise.resolve([]),
    listArticleVersions({ ...user }, id),
    db
      .select({
        id: articleComments.id,
        body: articleComments.body,
        createdAt: articleComments.createdAt,
        resolvedAt: articleComments.resolvedAt,
        authorName: users.displayName,
      })
      .from(articleComments)
      .leftJoin(users, eq(articleComments.authorId, users.id))
      .where(eq(articleComments.articleId, id)),
    listArticleHistory({ ...user }, id),
  ]);
  const budget = canWriteInAnyArea({ ...user }) ? null : await categoryBudgetForForm(article.issueId, article.id);
  return {
    article: {
      id: article.id,
      title: article.title,
      summary: article.summary,
      bodyMarkdown: article.bodyMarkdown,
      referencesMarkdown: article.referencesMarkdown,
      slug: article.slug,
      category: article.category,
      status: article.status,
      issueId: article.issueId,
      updatedAt: article.updatedAt,
      words: countWords(article.bodyMarkdown),
    },
    editable,
    // The source list stays editable after the text left the author (D-380)
    referencesEditable: !editable && article.status !== "published" && article.status !== "withdrawn",
    needsLicence: true,
    categories,
    versions,
    notes,
    history,
    budget: budget ? { ...budget, limit: CATEGORY_WORD_LIMIT, articleWarning: ARTICLE_WORD_WARNING } : null,
  };
};

/** /writer/articles/[id]/versions/[version] */
export const writerArticleVersion: TeamView = async (c) => {
  const user = await writerInner(c);
  const { article, version, previous } = await getArticleVersion({ ...user }, requiredParam(c, "id"), requiredParam(c, "version"));
  if (article.authorId !== user.id) throw notFound();
  return { article: { id: article.id, title: article.title }, version, previous };
};

/** /writer/agreement — the writer's contract, uploads, documents and accepted licences. */
export const writerAgreement: TeamView = async (c) => agreementData(c, panel(c, "writer"));

/** The contract page's data; the çizer page names their contribution in the text (D-288). */
export async function agreementData(c: ViewContext, user: SessionUser, contributionRole?: string) {
  const [profileRows, current, uploads, documents, acceptedLicences] = await Promise.all([
    db.select().from(users).where(eq(users.id, user.id)).limit(1),
    getCurrentAgreement(),
    listOwnSignedContracts({ ...user }),
    listOwnContributorDocuments({ ...user }),
    listOwnLicenceAcceptances({ ...user }),
  ]);
  const contractUploads = uploads.filter((row) => row.isContract);
  const verified = current
    ? (contractUploads.find((row) => row.status === "approved" && row.version === current.version) ?? null)
    : null;
  let text: string | null = null;
  let renderError: string | null = null;
  if (current && !verified) {
    try {
      const profile = profileRows[0]!;
      text = (await renderAgreementForWriter(contributionRole ? { ...profile, contributionRole } : profile)).markdown;
    } catch (error) {
      renderError =
        error instanceof AgreementRenderError
          ? `Sözleşme ayarları eksik: ${error.placeholders.join(", ")}. Yöneticiye bildirin.`
          : "Sözleşme metni hazırlanamadı. Yöneticiye bildirin.";
    }
  }
  return {
    signsContract: needsAuthorAgreement(user),
    current: current ? { version: current.version, publishedAt: current.publishedAt } : null,
    verified,
    pending: contractUploads.find((row) => row.status === "pending") ?? null,
    latest: contractUploads[0] ?? null,
    contractDocument: documents.some((row) => row.kind === "general_agreement" && row.status === "prepared"),
    textMarkdown: text,
    renderError,
    uploads,
    documents,
    acceptedLicences,
    maxUploadMb: MAX_SIGNED_CONTRACT_MB,
  };
};

/** /writer/announcements — opening the list counts as reading it (§9.2). */
export const writerAnnouncements: TeamView = async (c) => {
  const user = panel(c, "writer");
  const announcements = await listAnnouncementsFor({ ...user });
  await Promise.all(announcements.map((row) => markRead({ ...user }, row.id)));
  const waiting = (row: (typeof announcements)[number]) => row.requiresAcknowledgement && !row.acknowledgedAt;
  return {
    announcements: [...announcements.filter(waiting), ...announcements.filter((row) => !waiting(row))],
  };
};

/** Rendered HTML of a markdown text the app shows read-only (agreement, guides). */
export async function htmlOf(markdown: string | null): Promise<string | null> {
  return markdown === null ? null : renderMarkdown(markdown);
}
