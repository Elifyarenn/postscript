/** Shapes the Team app receives from /api/mobile/v1 (D-406, D-409). */
export type Role = "user" | "writer" | "editor" | "admin";

export type ApiErrorBody = {
  error: { code: string; message: string; fields?: Record<string, string[]> };
};

export type LoginResult =
  | { status: "two_factor"; challenge: string }
  | { status: "ok"; token: string; expiresAt: string; twoFactorSetupRequired: boolean };

/** `team.me`: the caller and the doors the server opens for them. */
export type TeamMe = {
  me: {
    id: string;
    displayName: string;
    penName: string | null;
    username: string | null;
    email: string;
    role: Role;
    writerStatus: "active" | "suspended" | null;
    editorStatus: "active" | "suspended" | null;
    isMainEditor: boolean;
    isIllustrator: boolean;
    isAuthorized: boolean;
    hybrid: boolean;
    areas: string[];
    twoFactorEnabled: boolean;
  };
  twoFactorSetupRequired: boolean;
  hasTeamAccess: boolean;
  panels: { writer: boolean; illustrator: boolean; editor: boolean; admin: boolean };
  can: {
    writerInnerPages: boolean;
    proposeTopics: boolean;
    signsContract: boolean;
    reviewTopics: boolean;
    contactTeam: boolean;
    manageMailQueue: boolean;
    manageAnnouncements: boolean;
    manageTemporaryAreas: boolean;
    manageIssues: boolean;
    reviewIllustrations: boolean;
    moderateCommunity: boolean;
  };
  counts: { pendingAnnouncements: number; unreadNotifications: number };
};

/** What a panel action answers: the web's ActionState, or where it would have redirected. */
export type ActionResult = {
  ok: true;
  result: { success?: string; error?: string; fieldErrors?: Record<string, string[]>; codes?: string[] } | null;
  redirect?: string | null;
};

export type ArticleStatus =
  | "draft"
  | "in_review"
  | "revision_requested"
  | "pending_admin_approval"
  | "accepted"
  | "awaiting_rights"
  | "ready_for_publishing"
  | "scheduled"
  | "published"
  | "archived"
  | "withdrawn";
