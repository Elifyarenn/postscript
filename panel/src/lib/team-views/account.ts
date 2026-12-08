/** PostScript Team's own entry views (D-409): who the caller is, what they may open, their account. */
import "server-only";
import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { listSessions } from "@/lib/auth/session";
import {
  canAccessAdminPanel,
  canAccessEditorPanel,
  canAccessIllustratorPanel,
  canAccessRestrictedWriterPages,
  canAccessWriterPanel,
  canContactTeam,
  canManageIssueAreaGrants,
  canManageIssues,
  canManageMailQueue,
  canModerateCommunity,
  canProposeTopics,
  canReviewIllustrations,
  canReviewTopicProposals,
  hasRole,
  isHybrid,
  needsAuthorAgreement,
} from "@/lib/auth/rbac";
import { contributionRoleLabel } from "@/lib/contributor-documents";
import { pendingAcknowledgements } from "@/services/announcements";
import { getEditorAssignment } from "@/services/editor-categories";
import { unreadNotificationCount } from "@/services/notifications";
import { countRecoveryCodesLeft, generateTotpSecret, otpauthUri } from "@/services/two-factor";
import { listOwnContributorDocuments } from "@/services/contributor-documents";
import { listOwnSignedContracts, MAX_SIGNED_CONTRACT_MB } from "@/services/signed-contracts";
import { listIssuesForIllustrations, listOwnIllustrations } from "@/services/illustrations";
import { MAX_ILLUSTRATION_MB } from "@/lib/illustration";
import { illustrator, type TeamView } from "./core";
import { agreementData } from "./writer";

/**
 * GET team.me — the caller and every door they may open, computed with the
 * panel's own rbac functions. The app draws its menus from this; the server
 * still checks every request on its own.
 */
export const teamMe: TeamView = async (c) => {
  const { user } = c;
  const [row] = await db
    .select({ role: users.role, isIllustrator: users.isIllustrator, isAuthorized: users.isAuthorized, totpEnabledAt: users.totpEnabledAt, penName: users.penName, username: users.username })
    .from(users)
    .where(eq(users.id, user.id))
    .limit(1);
  const isIllustrator = row?.isIllustrator === true;
  // A staff account that has not set up its second factor acts as a member (D-325)
  const twoFactorSetupRequired = row !== undefined && hasRole(row.role, "editor") && row.totpEnabledAt === null;
  const assignment = canAccessEditorPanel(user) ? await getEditorAssignment(user.id) : null;
  const writerPanel = canAccessWriterPanel(user);
  const [pending, unread] = await Promise.all([
    writerPanel ? pendingAcknowledgements({ ...user }) : Promise.resolve([]),
    unreadNotificationCount({ ...user }, "team"),
  ]);
  const panels = {
    writer: writerPanel,
    illustrator: canAccessIllustratorPanel(user, isIllustrator),
    editor: canAccessEditorPanel(user),
    admin: canAccessAdminPanel(user),
  };
  return {
    me: {
      id: user.id,
      displayName: user.displayName,
      penName: row?.penName ?? null,
      username: row?.username ?? null,
      email: user.email,
      role: row?.role ?? user.role,
      writerStatus: user.writerStatus,
      editorStatus: c.context.user.editorStatus,
      isMainEditor: assignment?.isMainEditor ?? false,
      isIllustrator,
      isAuthorized: row?.isAuthorized === true,
      hybrid: isHybrid(user),
      areas: assignment?.assignedAreas ?? [],
      twoFactorEnabled: row?.totpEnabledAt != null,
    },
    twoFactorSetupRequired,
    // Nothing to open: a reader, a banned account or staff before 2FA without another duty
    hasTeamAccess: Object.values(panels).some(Boolean),
    panels,
    can: {
      writerInnerPages: canAccessRestrictedWriterPages(user),
      proposeTopics: canProposeTopics(user),
      signsContract: needsAuthorAgreement(user),
      reviewTopics: assignment ? canReviewTopicProposals(user, assignment) : false,
      contactTeam: assignment ? canContactTeam(user, assignment) : false,
      manageMailQueue: canManageMailQueue(user, assignment),
      manageTemporaryAreas: canManageIssueAreaGrants(user, assignment),
      manageIssues: canManageIssues(user),
      reviewIllustrations: canReviewIllustrations(user),
      moderateCommunity: canModerateCommunity(user),
    },
    counts: { pendingAnnouncements: pending.length, unreadNotifications: unread },
  };
};

/** /account — profile, sessions, two-factor state; a fresh secret while 2FA is off. */
export const teamAccount: TeamView = async (c) => {
  const [profile] = await db.select().from(users).where(eq(users.id, c.user.id)).limit(1);
  const sessions = await listSessions(c.user.id);
  let twoFactorSetup: { secret: string; uri: string; qrPng: string } | null = null;
  if (profile!.totpEnabledAt === null) {
    const secret = generateTotpSecret();
    const uri = otpauthUri(secret, profile!.email);
    twoFactorSetup = { secret, uri, qrPng: await QRCode.toDataURL(uri, { width: 240, margin: 1 }) };
  }
  const [recoveryCodesLeft, documents, signedUploads] = await Promise.all([
    profile!.totpEnabledAt ? countRecoveryCodesLeft(profile!.id) : Promise.resolve(0),
    listOwnContributorDocuments({ ...c.user }),
    listOwnSignedContracts({ ...c.user }),
  ]);
  return {
    profile: {
      displayName: profile!.displayName,
      penName: profile!.penName,
      username: profile!.username,
      email: profile!.email,
      pendingEmail: profile!.pendingEmail,
      phone: profile!.phone,
      birthDate: profile!.birthDate,
      bio: profile!.bio,
      role: profile!.role,
      writerStatus: profile!.writerStatus,
      editorStatus: profile!.editorStatus,
      deletionRequestedAt: profile!.deletionRequestedAt,
      kvkkConsentVersion: profile!.kvkkConsentVersion,
    },
    sessions: sessions.map((row) => ({ ...row, current: row.id === c.context.sessionId })),
    twoFactor: { enabled: profile!.totpEnabledAt !== null, recoveryCodesLeft, setup: twoFactorSetup },
    documents,
    signedUploads,
    maxUploadMb: MAX_SIGNED_CONTRACT_MB,
  };
};

/** /cizer — the çizer's contract page; the contract names their contribution (D-288). */
export const illustratorOverview: TeamView = async (c) => {
  const user = await illustrator(c);
  const [profile] = await db.select().from(users).where(eq(users.id, c.user.id)).limit(1);
  const contributionRole = contributionRoleLabel({ role: profile!.role, isIllustrator: profile!.isIllustrator });
  return { ...(await agreementData(c, user, contributionRole ?? undefined)), contributionRole };
};

/** /cizer/cizimler */
export const illustratorDrawings: TeamView = async (c) => {
  const user = await illustrator(c);
  const [items, issues] = await Promise.all([listOwnIllustrations({ ...user }), listIssuesForIllustrations()]);
  return { items, issues, maxMb: MAX_ILLUSTRATION_MB, signsContract: needsAuthorAgreement(user) };
};
