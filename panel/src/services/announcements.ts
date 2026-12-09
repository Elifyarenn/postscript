/**
 * Announcements and their acknowledgements (§9.1 and §9.2).
 *
 * An announcement marked `requires_acknowledgement` locks the rest of the
 * writer panel until it is acknowledged. The agreement page is deliberately
 * exempt, otherwise a writer could be locked out of both at once.
 */
import { notifyAnnouncementPublished } from "@/services/auto-notify";
import "server-only";
import { and, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import {
  announcementReads,
  announcements,
  users,
  type Announcement,
  type Role,
} from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { canAccessEditorPanel, canManageAnnouncements, hasRole, type Actor } from "@/lib/auth/rbac";
import { env } from "@/lib/env";
import { badRequest, conflict, forbidden, notFound } from "@/lib/errors";
import { queueMails } from "@/services/mail-queue";
import * as templates from "@emails/templates";
import type { RequestMeta } from "./auth";

export const announcementSchema = z.strictObject({
  title: z.string().trim().min(3).max(200),
  bodyMarkdown: z.string().trim().min(3).max(20_000),
  audience: z.enum(["writers", "editors", "all_staff"]),
  severity: z.enum(["info", "important", "critical"]).default("info"),
  requiresAcknowledgement: z.boolean(),
  pinned: z.boolean(),
});

/** Which audiences a given role is part of. */
function audiencesFor(actor: Actor): ("writers" | "editors" | "all_staff")[] {
  if (hasRole(actor.role, "editor")) return ["editors", "all_staff", "writers"];
  if (hasRole(actor.role, "writer")) return ["writers", "all_staff"];
  return [];
}

export async function listAnnouncementsFor(actor: Actor) {
  const audiences = audiencesFor(actor);
  if (audiences.length === 0) return [];

  return db
    .select({
      id: announcements.id,
      title: announcements.title,
      bodyMarkdown: announcements.bodyMarkdown,
      audience: announcements.audience,
      severity: announcements.severity,
      requiresAcknowledgement: announcements.requiresAcknowledgement,
      pinned: announcements.pinned,
      publishedAt: announcements.publishedAt,
      readAt: announcementReads.readAt,
      acknowledgedAt: announcementReads.acknowledgedAt,
    })
    .from(announcements)
    .leftJoin(
      announcementReads,
      and(
        eq(announcementReads.announcementId, announcements.id),
        eq(announcementReads.userId, actor.id),
      ),
    )
    .where(
      and(
        isNull(announcements.deletedAt),
        isNotNull(announcements.publishedAt),
        inArray(announcements.audience, audiences),
      ),
    )
    .orderBy(desc(announcements.pinned), desc(announcements.publishedAt));
}

/**
 * Announcements this user must acknowledge before the rest of the panel opens.
 * The caller turns a non-empty result into a redirect.
 */
export async function pendingAcknowledgements(actor: Actor) {
  const all = await listAnnouncementsFor(actor);
  return all.filter((row) => row.requiresAcknowledgement && row.acknowledgedAt === null);
}

export async function markRead(actor: Actor, announcementId: string): Promise<void> {
  await db
    .insert(announcementReads)
    .values({ announcementId, userId: actor.id })
    .onConflictDoNothing();
}

export async function acknowledge(
  actor: Actor,
  announcementId: string,
  meta: RequestMeta,
): Promise<void> {
  const rows = await db
    .select()
    .from(announcements)
    .where(and(eq(announcements.id, announcementId), isNull(announcements.deletedAt)))
    .limit(1);
  if (rows.length === 0) throw notFound("Duyuru bulunamadı.");

  const now = new Date();
  await db
    .insert(announcementReads)
    .values({ announcementId, userId: actor.id, readAt: now, acknowledgedAt: now })
    .onConflictDoUpdate({
      target: [announcementReads.announcementId, announcementReads.userId],
      set: { acknowledgedAt: now, updatedAt: now },
    });

  await writeAudit({
    actorId: actor.id,
    action: "announcement.acknowledged",
    entityType: "announcements",
    entityId: announcementId,
    ip: meta.ip,
  });
}

/* ------------------------------------------------------------------ */
/* Authoring                                                           */
/* ------------------------------------------------------------------ */

/**
 * Whether this account may write, edit, publish and delete announcements
 * (D-414). The main editor's mark is read from the account, as the mail
 * queue does, so every caller (web, Team API, views) asks the same question.
 */
export async function mayManageAnnouncements(actor: Actor): Promise<boolean> {
  const [row] = actor.role === "editor"
    ? await db.select({ isMainEditor: users.isMainEditor }).from(users).where(eq(users.id, actor.id)).limit(1)
    : [];
  return canManageAnnouncements(actor, row ?? null);
}

async function assertAnnouncementManager(actor: Actor): Promise<void> {
  if (!(await mayManageAnnouncements(actor))) {
    throw forbidden("Duyuruları yalnızca yönetici ve ana editör yönetebilir.");
  }
}

export async function createAnnouncement(
  actor: Actor,
  rawInput: unknown,
  meta: RequestMeta,
): Promise<Announcement> {
  await assertAnnouncementManager(actor);

  const parsed = announcementSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw badRequest("Duyuru geçersiz.", z.flattenError(parsed.error).fieldErrors);
  }

  // A critical announcement always requires an acknowledgement: the audience
  // cannot dismiss it as a mere notice (module 5).
  const requiresAcknowledgement =
    parsed.data.severity === "critical" || parsed.data.requiresAcknowledgement;

  const [row] = await db
    .insert(announcements)
    .values({ ...parsed.data, requiresAcknowledgement })
    .returning();

  await writeAudit({
    actorId: actor.id,
    action: "announcement.created",
    entityType: "announcements",
    entityId: row!.id,
    after: { title: row!.title, audience: row!.audience, severity: row!.severity },
    ip: meta.ip,
  });

  return row!;
}

export async function publishAnnouncement(
  actor: Actor,
  announcementId: string,
  meta: RequestMeta,
): Promise<Announcement> {
  await assertAnnouncementManager(actor);

  const rows = await db
    .select()
    .from(announcements)
    .where(and(eq(announcements.id, announcementId), isNull(announcements.deletedAt)))
    .limit(1);
  const existing = rows[0];
  if (!existing) throw notFound("Duyuru bulunamadı.");
  if (existing.publishedAt) throw conflict("Bu duyuru zaten yayınlanmış.");

  const now = new Date();
  const [published] = await db
    .update(announcements)
    .set({ publishedAt: now, publishedBy: actor.id, updatedAt: now })
    .where(eq(announcements.id, announcementId))
    .returning();

  // §12: a mandatory announcement is also mailed, because it blocks the panel. The
  // mails are only queued here; the admin is not kept waiting for the mail server (D-269)
  if (published!.requiresAcknowledgement) {
    const recipients = await db
      .select({ id: users.id, email: users.email, displayName: users.displayName })
      .from(users)
      .where(
        and(
          isNull(users.deletedAt),
          published!.audience === "editors"
            ? inArray(users.role, ["editor", "admin"])
            : published!.audience === "writers"
              ? eq(users.role, "writer")
              : inArray(users.role, ["writer", "editor", "admin"]),
        ),
      );

    const url = `${env().APP_URL}/writer/announcements`;
    await queueMails(
      recipients.map((recipient) => ({
        to: recipient.email,
        ...templates.mandatoryAnnouncement({
          displayName: recipient.displayName,
          title: published!.title,
          url,
        }),
        // A double-submitted publish cannot mail anyone twice
        dedupeKey: `announcement:${announcementId}:${recipient.id}`,
      })),
    );
  }

  await notifyAnnouncementPublished(published!);

  await writeAudit({
    actorId: actor.id,
    action: "announcement.published",
    entityType: "announcements",
    entityId: announcementId,
    after: { audience: published!.audience, requiresAcknowledgement: published!.requiresAcknowledgement },
    ip: meta.ip,
  });

  return published!;
}

async function findLiveAnnouncement(announcementId: string): Promise<Announcement> {
  const rows = await db
    .select()
    .from(announcements)
    .where(and(eq(announcements.id, announcementId), isNull(announcements.deletedAt)))
    .limit(1);
  if (!rows[0]) throw notFound("Duyuru bulunamadı.");
  return rows[0];
}

/**
 * Editing is for drafts (D-414): a published announcement may already be read
 * and acknowledged as worded, so it is deleted and replaced, never rewritten.
 */
export async function updateAnnouncement(
  actor: Actor,
  announcementId: string,
  rawInput: unknown,
  meta: RequestMeta,
): Promise<Announcement> {
  await assertAnnouncementManager(actor);
  const existing = await findLiveAnnouncement(announcementId);
  if (existing.publishedAt) {
    throw conflict("Yayınlanmış duyuru düzenlenemez; silip yenisini yayınlayın.");
  }
  const parsed = announcementSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw badRequest("Duyuru geçersiz.", z.flattenError(parsed.error).fieldErrors);
  }
  const requiresAcknowledgement = parsed.data.severity === "critical" || parsed.data.requiresAcknowledgement;
  const [row] = await db
    .update(announcements)
    .set({ ...parsed.data, requiresAcknowledgement, updatedAt: new Date() })
    .where(eq(announcements.id, announcementId))
    .returning();
  await writeAudit({
    actorId: actor.id,
    action: "announcement.updated",
    entityType: "announcements",
    entityId: announcementId,
    before: { title: existing.title, audience: existing.audience, severity: existing.severity },
    after: { title: row!.title, audience: row!.audience, severity: row!.severity },
    ip: meta.ip,
  });
  return row!;
}

/**
 * Soft delete (D-414): the announcement leaves every list and stops blocking
 * anyone who had not acknowledged it; its read records stay for the audit.
 */
export async function deleteAnnouncement(actor: Actor, announcementId: string, meta: RequestMeta): Promise<void> {
  await assertAnnouncementManager(actor);
  const existing = await findLiveAnnouncement(announcementId);
  await db
    .update(announcements)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(eq(announcements.id, announcementId));
  await writeAudit({
    actorId: actor.id,
    action: "announcement.deleted",
    entityType: "announcements",
    entityId: announcementId,
    before: { title: existing.title, publishedAt: existing.publishedAt?.toISOString() ?? null },
    ip: meta.ip,
  });
}

/** Read report for the panels: who has seen and who has acknowledged. */
export async function readReport(actor: Actor, announcementId: string) {
  // Who read what is the managers' tool, not part of reading announcements
  await assertAnnouncementManager(actor);

  const rows = await db
    .select({ audience: announcements.audience })
    .from(announcements)
    .where(eq(announcements.id, announcementId))
    .limit(1);
  const announcement = rows[0];
  if (!announcement) throw notFound("Duyuru bulunamadı.");

  // Only the announcement's real audience is expected to read or acknowledge it
  const audienceRoles: Role[] =
    announcement.audience === "editors"
      ? ["editor", "admin"]
      : announcement.audience === "writers"
        ? ["writer"]
        : ["writer", "editor", "admin"];

  return db
    .select({
      userId: users.id,
      displayName: users.displayName,
      email: users.email,
      role: users.role,
      readAt: announcementReads.readAt,
      acknowledgedAt: announcementReads.acknowledgedAt,
    })
    .from(users)
    .leftJoin(
      announcementReads,
      and(
        eq(announcementReads.userId, users.id),
        eq(announcementReads.announcementId, announcementId),
      ),
    )
    .where(and(isNull(users.deletedAt), inArray(users.role, audienceRoles)))
    .orderBy(users.displayName);
}

export async function listAllAnnouncements(actor: Actor) {
  if (!canAccessEditorPanel(actor)) throw forbidden();
  return db
    .select()
    .from(announcements)
    .where(isNull(announcements.deletedAt))
    .orderBy(desc(announcements.createdAt));
}
