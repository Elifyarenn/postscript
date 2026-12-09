/**
 * What the mobile API hands out that the web pages never needed as data
 * (D-406): the signed-in member's own summary, a post as JSON, and profile
 * pictures for a bearer session. Every rule stays in the services it calls.
 */
import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { media, users, type Role } from "@/db/schema";
import { canModerateCommunity, hasRole, type Actor } from "@/lib/auth/rbac";
import { badRequest, notFound } from "@/lib/errors";
import { getStorage } from "@/lib/storage";
import { currentKvkk, needsKvkkNotice } from "@/services/kvkk";
import { isIssuePageMedia } from "@/services/media";
import { unreadNotificationCount } from "@/services/notifications";
import { unreadConversationCount } from "@/services/direct-messages";
import { isProfileImage } from "@/services/profile-images";
import { bioSchema, getMemberSettings, interestsSchema, setBio, setInterests, setUsername, usernameSchema } from "@/services/social";
import { dmPolicySchema, readReceiptsSchema, setDirectMessagePolicy, setReadReceipts } from "@/services/direct-messages";
import type { RequestMeta } from "@/services/auth";
import type { PostView } from "@/services/posts";

/** The role as stored, not as `withoutUnprovenStaffRights` lowered it for this request. */
export async function resolveRealRole(userId: string): Promise<Role> {
  const [row] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId)).limit(1);
  if (!row) throw notFound("Hesap bulunamadı.");
  return row.role;
}

/**
 * The member's own account summary. The e-mail address is the owner's own
 * data and appears here only; no other mobile answer carries it, nor the birth
 * date or the legal name (the display name is shown back to its owner only).
 */
export async function mobileMe(userId: string) {
  const [row] = await db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      role: users.role,
      writerStatus: users.writerStatus,
      editorStatus: users.editorStatus,
      emailVerifiedAt: users.emailVerifiedAt,
      isBanned: users.isBanned,
      isMainEditor: users.isMainEditor,
      birthDate: users.birthDate,
      totpEnabledAt: users.totpEnabledAt,
      kvkkConsentVersion: users.kvkkConsentVersion,
      deletionRequestedAt: users.deletionRequestedAt,
    })
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .limit(1);
  if (!row) throw notFound("Hesap bulunamadı.");

  const totpEnabled = row.totpEnabledAt !== null;
  const staff = hasRole(row.role, "editor");
  // Staff powers only after the second factor, as on the web (D-325)
  const actor: Actor = {
    id: row.id,
    role: staff && !totpEnabled ? "user" : row.role,
    writerStatus: row.writerStatus,
    editorStatus: staff && !totpEnabled ? null : row.editorStatus,
    emailVerifiedAt: row.emailVerifiedAt,
    isBanned: row.isBanned,
  };

  const [settings, kvkk] = await Promise.all([getMemberSettings(actor), currentKvkk()]);
  // The counters need a community handle; before one is chosen they are simply zero
  const [notifications, conversations] = settings.username
    ? await Promise.all([unreadNotificationCount(actor, "reader"), unreadConversationCount(actor).catch(() => 0)])
    : [await unreadNotificationCount(actor, "reader"), 0];

  return {
    email: row.email,
    displayName: row.displayName,
    role: row.role,
    isMainEditor: row.isMainEditor,
    isBanned: row.isBanned,
    emailVerified: row.emailVerifiedAt !== null,
    hasBirthDate: row.birthDate !== null,
    totpEnabled,
    twoFactorSetupRequired: staff && !totpEnabled,
    canModerate: canModerateCommunity(actor),
    deletionRequestedAt: row.deletionRequestedAt,
    kvkk: kvkk ? { version: kvkk.version, title: kvkk.title, needsNotice: needsKvkkNotice(row.kvkkConsentVersion, kvkk) } : null,
    settings,
    unread: { notifications, conversations },
  };
}

export type MobileMe = Awaited<ReturnType<typeof mobileMe>>;

/** A post for the app: the same fields the web cards draw, dates as ISO strings. */
export function toPostDto(post: PostView) {
  return {
    ...post,
    createdAt: post.createdAt.toISOString(),
  };
}

/**
 * The bytes of a profile picture or cover photo. Any other file answers 404,
 * the same as a missing one, so this cannot be used to probe the library.
 */
export async function readProfileImage(mediaId: string): Promise<{ bytes: Buffer; mimeType: string }> {
  const [row] = await db
    .select({ id: media.id, storageKey: media.storageKey, mime: media.mime, deletedAt: media.deletedAt })
    .from(media)
    .where(eq(media.id, mediaId))
    .limit(1);
  if (!row || row.deletedAt || isIssuePageMedia(row) || !(await isProfileImage(row.id))) {
    throw notFound("Dosya bulunamadı.");
  }
  const bytes = await getStorage().get({ bucket: "media", key: row.storageKey });
  return { bytes, mimeType: row.mime };
}

/** Profiles reach the app without ids, so a member is reported by handle. */
export async function memberIdForReport(username: unknown): Promise<string> {
  if (typeof username !== "string" || !/^[a-z0-9_.]{1,40}$/.test(username)) throw notFound("Üye bulunamadı.");
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.username, username), isNull(users.deletedAt)))
    .limit(1);
  if (!row) throw notFound("Üye bulunamadı.");
  return row.id;
}

/**
 * The app's settings save (PATCH /me/settings). Every field sent is checked
 * against its service's own schema before anything is written, so a bad
 * value refuses the whole request instead of leaving the earlier fields saved.
 * The handle goes first: it is the only write that can still be refused after
 * validation (taken meanwhile), and nothing has changed when it is.
 */
export async function applyMobileSettings(actor: Actor, body: Record<string, unknown>, meta: RequestMeta): Promise<void> {
  const known = ["username", "interests", "bio", "dmPolicy", "readReceipts"];
  const unknown = Object.keys(body).filter((key) => !known.includes(key));
  if (unknown.length > 0) throw badRequest("Bilinmeyen ayar.", Object.fromEntries(unknown.map((key) => [key, ["Bilinmeyen ayar."]])));

  const fields: Record<string, string[]> = {};
  const check = (key: string, ok: boolean) => {
    if (!ok) fields[key] = ["Geçersiz değer."];
  };
  if ("username" in body) check("username", usernameSchema.safeParse({ username: body.username }).success);
  if ("interests" in body) check("interests", interestsSchema.safeParse({ interests: body.interests }).success);
  if ("bio" in body) check("bio", bioSchema.safeParse({ bio: body.bio }).success);
  if ("dmPolicy" in body) check("dmPolicy", dmPolicySchema.safeParse({ dmPolicy: body.dmPolicy }).success);
  if ("readReceipts" in body) check("readReceipts", readReceiptsSchema.safeParse({ enabled: body.readReceipts }).success);
  if (Object.keys(fields).length > 0) throw badRequest("Ayarlar kaydedilmedi; işaretli alanları düzeltin.", fields);

  if ("username" in body) await setUsername(actor, { username: body.username }, meta);
  if ("interests" in body) await setInterests(actor, { interests: body.interests });
  if ("bio" in body) await setBio(actor, { bio: body.bio });
  if ("dmPolicy" in body) await setDirectMessagePolicy(actor, { dmPolicy: body.dmPolicy });
  if ("readReceipts" in body) await setReadReceipts(actor, { enabled: body.readReceipts });
}
