/**
 * Every read view PostScript Team may open (D-409), by a stable name. Each one
 * runs its web page's guard and service calls; nothing outside this list is
 * reachable through /api/mobile/v1/team/views.
 */
import "server-only";
import type { TeamView } from "./core";
import * as writer from "./writer";
import * as editor from "./editor";
import * as admin from "./admin";
import * as account from "./account";

export const TEAM_VIEWS: Record<string, TeamView> = {
  "team.me": account.teamMe,
  "account": account.teamAccount,
  "guide": account.teamGuide,
  "writer.overview": writer.writerOverview,
  "writer.topics": writer.writerTopics,
  "writer.articles": writer.writerArticles,
  "writer.newArticle": writer.writerNewArticle,
  "writer.article": writer.writerArticle,
  "writer.articleVersion": writer.writerArticleVersion,
  "writer.agreement": writer.writerAgreement,
  "writer.announcements": writer.writerAnnouncements,
  "cizer.overview": account.illustratorOverview,
  "cizer.drawings": account.illustratorDrawings,
  "editor.overview": editor.editorOverview,
  "editor.articles": editor.editorArticles,
  "editor.article": editor.editorArticle,
  "editor.articleVersion": editor.editorArticleVersion,
  "editor.topics": editor.editorTopics,
  "editor.media": editor.editorMedia,
  "editor.team": editor.editorTeam,
  "editor.temporaryAreas": editor.editorTemporaryAreas,
  "editor.applications": editor.editorApplications,
  "editor.mail": editor.mailQueue,
  "editor.announcements": editor.editorAnnouncements,
  "admin.overview": admin.adminOverview,
  "admin.notifications": admin.adminNotifications,
  "admin.users": admin.adminUsers,
  "admin.user": admin.adminUser,
  "admin.categories": admin.adminCategories,
  "admin.applications": admin.adminApplications,
  "admin.illustrations": admin.adminIllustrations,
  "admin.audit": admin.adminAudit,
  "admin.settings": admin.adminSettings,
  "admin.announcements": admin.announcementsAdmin,
  "admin.issues": admin.issuesAdmin,
  "admin.issuePages": admin.issuePagesAdmin,
  "admin.issueQuizzes": admin.issueQuizzesAdmin,
  "admin.agreements": admin.agreementsAdmin,
  "admin.awaitingUploads": admin.awaitingUploadsAdmin,
  "admin.document": admin.contributorDocumentAdmin,
  "admin.community": admin.communityAdmin,
  "admin.issueViews": admin.issueViewsAdmin,
  "admin.manorGame": admin.manorGameAdmin,
};
