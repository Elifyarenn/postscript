/** The admin panel's pages as data (D-409); each mirrors the page named in its comment. */
import "server-only";
import { and, asc, count, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { alias } from "drizzle-orm/pg-core";
import { kvkkVersions, roleChanges, roleEnum, users, type Role, type User } from "@/db/schema";
import { USER_SEGMENTS, type UserSegment } from "@/lib/user-segments";
import { calculateAge } from "@/lib/age";
import { AgreementRenderError } from "@/lib/agreement/render";
import { mayImportDesign, pendingSnapshot } from "@/services/issue-design";
import { announceOpenedSubmissionWindowsSoon } from "@/services/issue-mail";
import { acceptanceReport, listAgreementVersions, renderAgreementForWriter } from "@/services/agreements";
import { pendingAdminWork } from "@/services/admin-overview";
import { issueProcessSummaries } from "@/services/topics";
import {
  checkPromotionReadiness,
  findUserById,
  getUserOverview,
  listUsers,
} from "@/services/users";
import { listAllWriterAreasWithQuota } from "@/services/writer-areas";
import { listGrantableIssues, listIssueGrantsForUser } from "@/services/issue-grants";
import { listAreaGrantableIssues, listIssueAreaGrantsForUser } from "@/services/issue-area-grants";
import { listEditorAreasWithHolders, listEditorCategories } from "@/services/editor-categories";
import { getApplicationProcess, listApplicationsByStatus } from "@/services/writer-applications";
import { listIllustrationsForReview } from "@/services/illustrations";
import { queryAuditLog } from "@/services/audit-query";
import { getSiteSettings, PLACEHOLDER_BY_KEY, SETTING_LABELS, SITE_SETTING_KEYS } from "@/services/site-settings";
import { ELIGIBILITY_RULES } from "@/lib/writer-eligibility";
import { listAllAnnouncements, readReport } from "@/services/announcements";
import { findIssue, listIssueArticles, listIssues } from "@/services/issues";
import { listMedia } from "@/services/media";
import { countIssueMailRecipients } from "@/services/issue-published-mail";
import { activeIssueSource, getActiveIssue } from "@/services/active-issue";
import { listIssuePages } from "@/services/issue-pages";
import { listArticles } from "@/services/articles";
import { listQuizzes } from "@/services/issue-quizzes";
import { listLicenceAcceptances } from "@/services/licence-acceptances";
import { licenceCommercialUse, listLicenceScopeOptions } from "@/services/contributor-documents";
import { readAgreementTemplate, templateHash, TEMPLATE_FILE } from "@/lib/agreement/template";
import { extractPlaceholders } from "@/lib/agreement/render";
import { countPendingVerifications, listForCountersign } from "@/services/signed-contracts";
import { designKeyOf } from "@/lib/issue-design/manifest";
import { listSignedContracts } from "@/services/signed-contracts";
import { listUnlicensedFormerWriterWorks } from "@/services/unlicensed-works";
import { listAwaitingUploads, listContributorDocuments, viewContributorDocument } from "@/services/contributor-documents";
import { countRecentPostActivity, listRecentPostsForAdmin } from "@/services/posts";
import { listAllBannedWords, listAllCommentsForAdmin, listAllMessagesForAdmin } from "@/services/community";
import { listCommunitiesForAdmin } from "@/services/communities";
import { listReports } from "@/services/reports";
import { pushCampaignOverview } from "@/services/push-campaigns";
import { listMagazineAnonBox, unreadMagazineAnonCount } from "@/services/anon-box";
import { issueViewReport } from "@/services/issue-views";
import { manorGameReport } from "@/services/manor-game-stats";
import { adminWithinEditor, panel, param, periodsOf, requiredParam, type TeamView } from "./core";

/** An account as the admin sees it, without the secrets the database holds for it. */
function safeUser(user: User) {
  const { passwordHash: _password, totpSecret: _totp, ...rest } = user;
  return rest;
}

/** /admin */
export const adminOverview: TeamView = async (c) => {
  const user = panel(c, "admin");
  await announceOpenedSubmissionWindowsSoon();
  const [byRole, agreement, pending, issueSummaries, withoutPenName, promotable] = await Promise.all([
    db
      .select({ role: users.role, isIllustrator: users.isIllustrator, total: count() })
      .from(users)
      .where(isNull(users.deletedAt))
      .groupBy(users.role, users.isIllustrator),
    acceptanceReport({ ...user }),
    pendingAdminWork({ ...user }),
    issueProcessSummaries({ ...user }, new Date()),
    db
      .select({ id: users.id, displayName: users.displayName })
      .from(users)
      .where(
        and(
          inArray(users.role, ["writer", "editor", "admin"]),
          isNull(users.penName),
          isNull(users.deletedAt),
          eq(users.isBanned, false),
        ),
      )
      .orderBy(asc(users.displayName)),
    db
      .select({ total: count() })
      .from(users)
      .where(
        and(
          eq(users.role, "user"),
          isNotNull(users.emailVerifiedAt),
          isNotNull(users.birthDate),
          isNotNull(users.kvkkConsentAt),
          eq(users.isBanned, false),
          isNull(users.deletedAt),
        ),
      ),
  ]);
  // A roleless çizer counts as a çizer, not a reader (D-244)
  const counts: Record<string, number> = { illustrator: 0 };
  for (const row of byRole) {
    if (row.isIllustrator) counts.illustrator! += row.total;
    if (row.role === "user" && row.isIllustrator) continue;
    counts[row.role] = (counts[row.role] ?? 0) + row.total;
  }
  return {
    counts,
    agreement,
    pending,
    queues: [
      { label: "Açık içerik bildirimi", total: pending.openReports, target: "admin.reports" },
      { label: "Yönetim onayı bekleyen yazar başvurusu", total: pending.applicationsAwaitingAdmin, target: "admin.applications" },
      { label: "Yayın kuyruğunda onay bekleyen yazı", total: pending.articlesAwaitingAdmin, target: "editor.articles?status=ready_for_publishing" },
    ],
    issueSummaries,
    withoutPenName,
    promotable: promotable[0]?.total ?? 0,
  };
};

/** /admin/users[/<segment>]?q=&role= */
export const adminUsers: TeamView = async (c) => {
  const user = panel(c, "admin");
  const segment = (USER_SEGMENTS as readonly string[]).includes(param(c, "segment") ?? "")
    ? (param(c, "segment") as UserSegment)
    : "all";
  const rawRole = param(c, "role");
  const role = segment === "all" && roleEnum.enumValues.includes(rawRole as Role) ? (rawRole as Role) : undefined;
  const illustrator = segment === "all" && rawRole === "illustrator";
  return {
    segment,
    users: await listUsers({ ...user }, { segment, query: param(c, "q") ?? undefined, role, illustrator, limit: 200 }),
  };
};

/** /admin/users/[id] — the account card with everything its actions need. */
export const adminUser: TeamView = async (c) => {
  const user = panel(c, "admin");
  const id = requiredParam(c, "id");
  const target = await findUserById(id);
  const actor = { ...user };
  const writes = target.writerStatus !== null && target.role !== "user";
  const takesTemporaryAreas = writes && target.role !== "admin";
  const [readiness, pipeline, areas, editorDuties, editorAreas, overview, issueGrants, grantableIssues, areaGrants, areaIssues] =
    await Promise.all([
      checkPromotionReadiness(target),
      getApplicationProcess(actor, id),
      listAllWriterAreasWithQuota(),
      target.role === "editor" ? listEditorCategories(id) : Promise.resolve([]),
      target.role === "editor" ? listEditorAreasWithHolders() : Promise.resolve([]),
      getUserOverview(actor, id),
      writes ? listIssueGrantsForUser(actor, id) : Promise.resolve([]),
      writes ? listGrantableIssues(actor) : Promise.resolve([]),
      takesTemporaryAreas ? listIssueAreaGrantsForUser(actor, id) : Promise.resolve([]),
      takesTemporaryAreas ? listAreaGrantableIssues(actor) : Promise.resolve([]),
    ]);
  // §9: the filled contract a reader would sign, for reading before approving; never stored
  let contractPreview: { markdown: string; hash: string } | { error: string } | null = null;
  if (target.role === "user") {
    try {
      contractPreview = await renderAgreementForWriter(target);
    } catch (error) {
      contractPreview = {
        error:
          error instanceof AgreementRenderError
            ? `Sözleşme ayarları eksik: ${error.placeholders.join(", ")}.`
            : "Sözleşme metni hazırlanamadı.",
      };
    }
  }
  const changer = alias(users, "changer");
  const roleHistory = await db
    .select({
      id: roleChanges.id,
      oldRole: roleChanges.oldRole,
      newRole: roleChanges.newRole,
      note: roleChanges.note,
      createdAt: roleChanges.createdAt,
      changedByName: changer.displayName,
    })
    .from(roleChanges)
    .leftJoin(changer, eq(roleChanges.changedBy, changer.id))
    .where(eq(roleChanges.userId, id))
    .orderBy(desc(roleChanges.createdAt));
  return {
    user: safeUser(target),
    roleHistory,
    eligibilityRules: ELIGIBILITY_RULES,
    twoFactorEnabled: target.totpEnabledAt !== null,
    age: target.birthDate ? calculateAge(target.birthDate) : null,
    hybrid: target.role === "editor" && target.writerStatus !== null,
    readiness,
    pipeline,
    overview,
    areas,
    editorDuties,
    editorAreas,
    issueGrants,
    grantableIssues: grantableIssues
      .filter((issue) => !issueGrants.some((grant) => grant.issueId === issue.id))
      .map((issue) => ({ id: issue.id, number: issue.number, title: issue.title })),
    takesTemporaryAreas,
    areaGrants,
    areaIssues: areaIssues.map((issue) => ({ id: issue.id, number: issue.number, title: issue.title })),
    temporaryAreaChoices: areas.filter(
      (area) => area.isActive && area.name !== target.writerArea && area.name !== target.writerArea2,
    ),
    contractPreview,
  };
};

/** /admin/categories */
export const adminCategories: TeamView = async (c) => {
  panel(c, "admin");
  return { areas: await listAllWriterAreasWithQuota() };
};

/** /admin/applications */
export const adminApplications: TeamView = async (c) => {
  const user = panel(c, "admin");
  const actor = { ...user };
  const [queue, all] = await Promise.all([
    listApplicationsByStatus(actor, ["editor_approved"], 100),
    listApplicationsByStatus(actor, ["submitted", "editor_approved", "admin_approved", "signed", "editor_rejected", "admin_rejected"], 200),
  ]);
  return { queue, all };
};

/** /admin/cizimler */
export const adminIllustrations: TeamView = async (c) => {
  const user = panel(c, "admin");
  const [items, areas] = await Promise.all([listIllustrationsForReview({ ...user }), listAllWriterAreasWithQuota()]);
  return { items, areas };
};

/** /admin/audit?action=&entityType=&from=&to= */
export const adminAudit: TeamView = async (c) => {
  const user = panel(c, "admin");
  const filters = {
    action: param(c, "action") ?? undefined,
    entityType: param(c, "entityType") ?? undefined,
    from: param(c, "from") ?? undefined,
    to: param(c, "to") ?? undefined,
  };
  return { filters, rows: await queryAuditLog({ ...user }, filters) };
};

/** /admin/settings — the künye and contract placeholders. */
export const adminSettings: TeamView = async (c) => {
  panel(c, "admin");
  const [settings, kvkk] = await Promise.all([
    getSiteSettings(),
    db
      .select({ version: kvkkVersions.version, title: kvkkVersions.title, publishedAt: kvkkVersions.publishedAt, isCurrent: kvkkVersions.isCurrent })
      .from(kvkkVersions)
      .orderBy(desc(kvkkVersions.version))
      .limit(20),
  ]);
  // Same sample render as the web page: proves the values can fill a contract
  let renderCheck: { ok: true } | { ok: false; reason: string };
  try {
    await renderAgreementForWriter({ displayName: "Örnek Yazar", birthDate: "1990-01-01", email: "ornek@postscriptmag.com", penName: null } as never);
    renderCheck = { ok: true };
  } catch (error) {
    renderCheck = { ok: false, reason: error instanceof AgreementRenderError ? error.message : "Sözleşme render edilemedi." };
  }
  return {
    settings,
    fields: SITE_SETTING_KEYS.map((key) => ({ key, label: SETTING_LABELS[key], hint: PLACEHOLDER_BY_KEY[key] ?? null })),
    kvkkVersions: kvkk,
    renderCheck,
  };
};

/** /admin/announcements and /editor/announcements, with each one's read report. */
export const announcementsAdmin: TeamView = async (c) => {
  const user = adminWithinEditor(c);
  const rows = await listAllAnnouncements({ ...user });
  const reports = await Promise.all(rows.map((row) => readReport({ ...user }, row.id)));
  return { announcements: rows.map((row, index) => ({ ...row, report: reports[index] })) };
};

/** /editor/issues — every issue with its articles, covers and the publish mail count. */
export const issuesAdmin: TeamView = async (c) => {
  const user = adminWithinEditor(c);
  const actor = { ...user };
  const issueRows = await listIssues(actor);
  const [covers, withArticles, activeIssue, activeSource] = await Promise.all([
    listMedia(actor, 100),
    Promise.all(issueRows.map(async (issue) => ({ issue, articles: await listIssueArticles(issue.id) }))),
    getActiveIssue(),
    activeIssueSource(),
  ]);
  const mailRecipients = issueRows.some((issue) => issue.status === "published") ? await countIssueMailRecipients(actor) : 0;
  return {
    issues: withArticles.map(({ issue, articles }) => ({ ...issue, periods: periodsOf(issue), articles })),
    covers: covers.filter((item) => item.mime.startsWith("image/")),
    activeIssueId: activeIssue?.id ?? null,
    activeSource,
    mailRecipients,
  };
};

/** /editor/issues/[id]/sayfalar */
export const issuePagesAdmin: TeamView = async (c) => {
  const user = adminWithinEditor(c);
  const actor = { ...user };
  const issue = await findIssue(requiredParam(c, "issueId"));
  const [pages, media, articles, areas, snapshot] = await Promise.all([
    listIssuePages(actor, issue.id),
    listMedia(actor, 200),
    listArticles(actor, { issueId: issue.id, limit: 200 }).then((list) => list.items),
    listAllWriterAreasWithQuota(),
    // Undoing is offered on the admins' working issue only (D-342)
    issue.adminOnly ? pendingSnapshot(issue.id) : Promise.resolve(null),
  ]);
  return {
    issue: { id: issue.id, number: issue.number, title: issue.title, status: issue.status, adminOnly: issue.adminOnly },
    hasDesignPages: pages.some((page) => designKeyOf(page.label) !== null),
    canImportDesign: mayImportDesign(issue),
    snapshot,
    pages,
    media: media.filter((item) => item.mime.startsWith("image/")),
    articles: articles.map((row) => ({ id: row.id, title: row.title, status: row.status, category: row.category })),
    areas,
  };
};

/** /editor/issues/[id]/testler */
export const issueQuizzesAdmin: TeamView = async (c) => {
  const user = adminWithinEditor(c);
  const issue = await findIssue(requiredParam(c, "issueId"));
  return {
    issue: { id: issue.id, number: issue.number, title: issue.title },
    quizzes: await listQuizzes({ ...user }, issue.id),
  };
};

/** /admin/agreements — versions, signed copies, licences, documents. */
export const agreementsAdmin: TeamView = async (c) => {
  const user = panel(c, "admin");
  const actor = { ...user };
  const [versions, report, signed, licences, unlicensed, documents, settings, licenceScopes, commercialUse] = await Promise.all([
    listAgreementVersions(actor),
    acceptanceReport(actor),
    listSignedContracts(actor),
    listLicenceAcceptances(actor),
    listUnlicensedFormerWriterWorks(actor),
    listContributorDocuments(actor),
    getSiteSettings(),
    listLicenceScopeOptions(actor),
    licenceCommercialUse(),
  ]);
  const hash = templateHash();
  const template = {
    file: TEMPLATE_FILE,
    hash,
    placeholders: extractPlaceholders(readAgreementTemplate()),
    alreadyVersioned: versions.some((version) => version.bodyHash === hash),
  };
  return { versions, report, signed, licences, unlicensed, documents, settings, licenceScopes, commercialUse, template };
};

/** /admin/agreements/imza — prepared documents waiting for their signed copy. */
export const awaitingUploadsAdmin: TeamView = async (c) => {
  const user = panel(c, "admin");
  const former = param(c, "former") === "1";
  const [items, countersign, pendingVerifications] = await Promise.all([
    listAwaitingUploads({ ...user }, { former }),
    listForCountersign({ ...user }, { includeFormer: true }),
    countPendingVerifications({ ...user }),
  ]);
  return { former, items, countersign, pendingVerifications };
};

/** /admin/agreements/documents/[id] */
export const contributorDocumentAdmin: TeamView = async (c) => {
  const user = panel(c, "admin");
  return { document: await viewContributorDocument({ ...user }, requiredParam(c, "id")) };
};

/** /admin/community and its tabs, by `tab`. */
export const communityAdmin: TeamView = async (c) => {
  const user = panel(c, "admin");
  const actor = { ...user };
  switch (param(c, "tab") ?? "overview") {
    case "reports":
      return {
        open: await listReports(actor, "open"),
        closed: await listReports(actor, "closed", 50),
      };
    case "posts":
      return { posts: await listRecentPostsForAdmin(actor) };
    case "comments":
      return { comments: await listAllCommentsForAdmin(actor), messages: await listAllMessagesForAdmin(actor) };
    case "communities":
      return { communities: await listCommunitiesForAdmin(actor) };
    case "banned-words":
      return { words: await listAllBannedWords(actor) };
    case "anon":
      return { items: await listMagazineAnonBox(actor, param(c, "view") === "archive" ? "archive" : "inbox") };
    default: {
      const [activity, words, communities, reports, anon] = await Promise.all([
        countRecentPostActivity(actor),
        listAllBannedWords(actor),
        listCommunitiesForAdmin(actor),
        listReports(actor, "open"),
        unreadMagazineAnonCount(actor),
      ]);
      return {
        activity,
        bannedWords: words.length,
        communities: communities.length,
        openCommunities: communities.filter((community) => !community.archived).length,
        openReports: reports.length,
        overdueReports: reports.filter((report) => report.overdue).length,
        firstOpenReports: reports.slice(0, 5),
        unreadAnon: anon,
      };
    }
  }
};

/** /admin/views */
export const issueViewsAdmin: TeamView = async (c) => {
  const user = panel(c, "admin");
  return { issues: await issueViewReport({ ...user }) };
};

/** /admin/oyun */
export const manorGameAdmin: TeamView = async (c) => {
  const user = panel(c, "admin");
  return { report: await manorGameReport({ ...user }) };
};

/** Notification composer (D-411): groups, templates, planned and sent broadcasts, member search. */
export const adminNotifications: TeamView = async (c) => {
  const user = panel(c, "admin");
  return pushCampaignOverview({ ...user }, c.query.get("q"));
};
