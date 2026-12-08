/**
 * Database backed sessions (DECISIONS.md D-005).
 *
 * The cookie carries a random token; the database stores only a peppered
 * sha256 of it. Sessions can therefore be revoked instantly, which is the whole
 * reason the specification rules out JWT.
 */
import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { and, eq, isNull, ne, desc } from "drizzle-orm";
import { db } from "@/db/client";
import { sessions, users, type EditorStatus, type Role, type WriterStatus } from "@/db/schema";
import { hashToken, randomToken } from "@/lib/crypto";
import { env, isProduction } from "@/lib/env";
import { AppError, forbidden, unauthorized } from "@/lib/errors";
import { bearerScope } from "./bearer-scope";
import {
  canAccessAdminPanel,
  canAccessEditorPanel,
  canAccessWriterPanel,
  canPreviewManorGame,
  hasRole,
  type Actor,
} from "./rbac";

export const SESSION_COOKIE = "ps_session";

export type SessionUser = Actor & {
  email: string;
  displayName: string;
  penName: string | null;
  kvkkConsentAt: Date | null;
  /** The KVKK notice version the member last read; older than current shows the banner (D-104). */
  kvkkConsentVersion: number | null;
  birthDate: string | null;
  /** Set when the account was registered through the public writer form. */
  writerIntentAt: Date | null;
  /** True once the user completed the TOTP setup; the login then needs a code. */
  totpEnabled: boolean;
  /** For the "Ana editör" tag only (D-312); the main editor's powers come from `editor-categories`. */
  isMainEditor: boolean;
  /** For the Tasarımcı tag only (D-312); the designer panel checks the mark itself. */
  isIllustrator: boolean;
};

export type AuthContext = {
  user: SessionUser;
  sessionId: string;
};

/* ------------------------------------------------------------------ */
/* Request metadata                                                    */
/* ------------------------------------------------------------------ */

/** Client IP and user agent, recorded on sessions and on every legal signature. */
export async function requestMetadata(): Promise<{ ip: string | null; userAgent: string | null }> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() ?? headerList.get("x-real-ip") ?? null;
  return { ip, userAgent: headerList.get("user-agent") };
}

/* ------------------------------------------------------------------ */
/* Creating and destroying sessions                                    */
/* ------------------------------------------------------------------ */

/**
 * Stores a new session and returns its raw token without touching cookies. The
 * mobile API hands the token over in the response body (D-406); the web wraps
 * it in the httpOnly cookie below. Both are the same row, revoked the same way.
 */
export async function createSessionRecord(input: {
  userId: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<{ rawToken: string; sessionId: string; expiresAt: Date }> {
  const config = env();
  const rawToken = randomToken(32);
  const tokenHash = hashToken(rawToken, config.SESSION_SECRET);
  const expiresAt = new Date(Date.now() + config.SESSION_MAX_AGE_DAYS * 86_400_000);

  const [row] = await db
    .insert(sessions)
    .values({
      userId: input.userId,
      tokenHash,
      ip: input.ip,
      userAgent: input.userAgent,
      expiresAt,
    })
    .returning({ id: sessions.id });

  return { rawToken, sessionId: row!.id, expiresAt };
}

export async function createSession(input: {
  userId: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<string> {
  const { rawToken, expiresAt } = await createSessionRecord(input);

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction(),
    path: "/",
    expires: expiresAt,
  });

  return rawToken;
}

export async function destroyCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE)?.value;

  if (rawToken) {
    const tokenHash = hashToken(rawToken, env().SESSION_SECRET);
    await db
      .update(sessions)
      .set({ revokedAt: new Date(), updatedAt: new Date() })
      .where(eq(sessions.tokenHash, tokenHash));
  }
  cookieStore.delete(SESSION_COOKIE);
}

/** Signs one raw token out, for the mobile API's logout (D-406). */
export async function revokeSessionToken(rawToken: string): Promise<void> {
  const tokenHash = hashToken(rawToken, env().SESSION_SECRET);
  await db
    .update(sessions)
    .set({ revokedAt: new Date(), updatedAt: new Date() })
    .where(eq(sessions.tokenHash, tokenHash));
}

/** Used by password reset and by "sign out everywhere". */
export async function revokeAllSessions(userId: string, exceptSessionId?: string): Promise<void> {
  const condition = exceptSessionId
    ? and(eq(sessions.userId, userId), ne(sessions.id, exceptSessionId), isNull(sessions.revokedAt))
    : and(eq(sessions.userId, userId), isNull(sessions.revokedAt));

  await db.update(sessions).set({ revokedAt: new Date(), updatedAt: new Date() }).where(condition);
}

export async function revokeSession(userId: string, sessionId: string): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)));
}

export async function listSessions(userId: string) {
  return db
    .select({
      id: sessions.id,
      ip: sessions.ip,
      userAgent: sessions.userAgent,
      lastSeenAt: sessions.lastSeenAt,
      createdAt: sessions.createdAt,
      expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)))
    .orderBy(desc(sessions.lastSeenAt));
}

/**
 * A `ps_session` cookie that opens no session any more (D-365): idle past
 * `SESSION_IDLE_DAYS`, signed out elsewhere, revoked, or of a deleted account.
 * The cookie lives `SESSION_MAX_AGE_DAYS`, longer than the idle limit, and a
 * page cannot delete a cookie while it renders. Left in place it kept the
 * visitor off the cached anonymous pages (D-351): the rewrite only asks
 * whether the cookie is there.
 */
export async function hasStaleSessionCookie(): Promise<boolean> {
  const cookieStore = await cookies();
  if (!cookieStore.get(SESSION_COOKIE)?.value) return false;
  return (await getAuthContext()) === null;
}

/**
 * Deletes the session cookie when it opens nothing, from a server action.
 * Checked again here rather than trusting the page: a sign-in in another tab
 * may have replaced the cookie since, and a working session must survive.
 * Returns whether it deleted.
 */
export async function clearStaleSessionCookie(): Promise<boolean> {
  const cookieStore = await cookies();
  if (!cookieStore.get(SESSION_COOKIE)?.value) return false;
  if ((await loadAuthContext()) !== null) return false;
  cookieStore.delete(SESSION_COOKIE);
  return true;
}

/* ------------------------------------------------------------------ */
/* Reading the current session                                         */
/* ------------------------------------------------------------------ */

/**
 * Resolves the caller from the session cookie, or null when there is no valid
 * session. Also refreshes `last_seen_at`, which is what makes the 7 day
 * inactivity rule work.
 *
 * Memoised per request (D-171): a layout and its page both guard themselves,
 * and each call used to cost a database round trip. Server actions and route
 * handlers run outside React's render, where `cache` passes every call through.
 */
export const getAuthContext = cache(loadAuthContext);

async function loadAuthContext(): Promise<AuthContext | null> {
  // A PostScript Team request already resolved its bearer session (D-409)
  const scoped = bearerScope();
  if (scoped) return scoped;
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE)?.value;
  if (!rawToken) return null;
  return resolveSessionToken(rawToken);
}

/**
 * The one place a raw session token becomes a caller: the cookie above and the
 * mobile API's bearer header (D-406) both end here, so the idle limit, revocation
 * and the deleted-account rule cannot differ between them.
 */
export async function resolveSessionToken(rawToken: string): Promise<AuthContext | null> {
  if (rawToken.length < 16 || rawToken.length > 200) return null;
  const config = env();
  const tokenHash = hashToken(rawToken, config.SESSION_SECRET);

  const rows = await db
    .select({
      sessionId: sessions.id,
      expiresAt: sessions.expiresAt,
      lastSeenAt: sessions.lastSeenAt,
      revokedAt: sessions.revokedAt,
      userId: users.id,
      email: users.email,
      displayName: users.displayName,
      penName: users.penName,
      role: users.role,
      writerStatus: users.writerStatus,
      editorStatus: users.editorStatus,
      emailVerifiedAt: users.emailVerifiedAt,
      isBanned: users.isBanned,
      kvkkConsentAt: users.kvkkConsentAt,
      kvkkConsentVersion: users.kvkkConsentVersion,
      birthDate: users.birthDate,
      writerIntentAt: users.writerIntentAt,
      totpEnabledAt: users.totpEnabledAt,
      isMainEditor: users.isMainEditor,
      isIllustrator: users.isIllustrator,
      deletedAt: users.deletedAt,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.tokenHash, tokenHash))
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  const now = Date.now();
  const idleLimitMs = config.SESSION_IDLE_DAYS * 86_400_000;

  const invalid =
    row.revokedAt !== null ||
    row.deletedAt !== null ||
    row.expiresAt.getTime() <= now ||
    now - row.lastSeenAt.getTime() > idleLimitMs;

  if (invalid) return null;

  // Touch the session, but not on every single request: once a minute is plenty
  if (now - row.lastSeenAt.getTime() > 60_000) {
    await db
      .update(sessions)
      .set({ lastSeenAt: new Date(now), updatedAt: new Date(now) })
      .where(eq(sessions.id, row.sessionId));
  }

  const user: SessionUser = {
    id: row.userId,
    email: row.email,
    displayName: row.displayName,
    penName: row.penName,
    role: row.role as Role,
    writerStatus: row.writerStatus as WriterStatus | null,
    editorStatus: row.editorStatus as EditorStatus | null,
    emailVerifiedAt: row.emailVerifiedAt,
    isBanned: row.isBanned,
    kvkkConsentAt: row.kvkkConsentAt,
    kvkkConsentVersion: row.kvkkConsentVersion,
    birthDate: row.birthDate,
    writerIntentAt: row.writerIntentAt,
    totpEnabled: row.totpEnabledAt !== null,
    isMainEditor: row.isMainEditor,
    isIllustrator: row.isIllustrator,
  };

  return { user, sessionId: row.sessionId };
}

/* ------------------------------------------------------------------ */
/* Guards                                                              */
/* ------------------------------------------------------------------ */

/**
 * Throws 401 when there is no session. Every mutation starts here.
 *
 * An address that has not been verified gets nothing: not the profile, not a
 * password change, not a session list. Since D-067 a new account only exists
 * once its address is verified, so this check is the safety net for accounts
 * created before the two-step flow (D-034).
 */
export async function requireAuth(): Promise<AuthContext> {
  return assertUsableSession(await getAuthContext());
}

/** `requireAuth`'s checks on an already resolved session; the mobile API uses it too (D-406). */
export function assertUsableSession(context: AuthContext | null): AuthContext {
  if (!context) throw unauthorized();
  if (context.user.isBanned) throw forbidden("Hesabınız askıya alınmış.");

  if (context.user.emailVerifiedAt === null) {
    throw forbidden("Önce e-posta adresinizi doğrulamanız gerekiyor.");
  }

  return context;
}

/**
 * An editor or admin who has not set up the mandatory second factor holds a
 * session made with the password alone. `requireRole` and `guardPanel` bounce
 * such a session to the setup screen, but the routes that only ask for a
 * member (the reader, page pictures, files) would otherwise grant it the
 * role's reach: unpublished issues, every contract file (D-325). Until the
 * second factor exists, the account reads as an ordinary member.
 */
export function withoutUnprovenStaffRights(context: AuthContext): AuthContext {
  const { user } = context;
  if (user.totpEnabled || !hasRole(user.role, "editor")) return context;
  return { ...context, user: { ...user, role: "user", editorStatus: null } };
}

/** `requireAuth` for the file routes: staff powers only after the second factor (D-325). */
export async function requireAuthForFiles(): Promise<AuthContext> {
  return withoutUnprovenStaffRights(await requireAuth());
}

/** Throws 401/403 unless the caller holds at least `minimum` and passed 2FA. */
export async function requireRole(minimum: Role): Promise<AuthContext> {
  return assertSessionRole(await requireAuth(), minimum);
}

/** `requireRole`'s checks on a usable session; shared with the mobile API (D-406). */
export function assertSessionRole(context: AuthContext, minimum: Role): AuthContext {
  const { user } = context;

  if (!hasRole(user.role, minimum)) throw forbidden();
  if (user.emailVerifiedAt === null) {
    throw forbidden("Önce e-posta adresinizi doğrulamanız gerekiyor.");
  }
  const allowed =
    minimum === "user" ||
    (minimum === "writer" && canAccessWriterPanel(user)) ||
    (minimum === "editor" && canAccessEditorPanel(user)) ||
    (minimum === "admin" && canAccessAdminPanel(user));

  if (!allowed) throw forbidden();

  // TOTP is mandatory for the editorial and admin roles (CLAUDE.md rules).
  // A session for such a user only exists after the code passed, so anyone who
  // has not set the second factor up yet is bounced to the setup screen.
  if (minimum === "editor" || minimum === "admin") {
    if (!user.totpEnabled) throw twoFactorRequired();
  }

  return context;
}

/** The manor game's actions check the same door as its page (D-263). */
export async function requireManorGamePreview(): Promise<AuthContext> {
  const context = await requireAuth();
  if (!canPreviewManorGame(context.user)) throw forbidden();
  return context;
}

/** 403 with a code the panel layout turns into the 2FA setup screen. */
export function twoFactorRequired(): AppError {
  return new AppError("two_factor_required", "Bu panel için iki adımlı doğrulama zorunludur.");
}
