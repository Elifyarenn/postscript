/**
 * Admin broadcasts from PostScript Team (D-411): a text sent now or at a
 * planned minute to groups and chosen members, with reusable templates.
 *
 * A broadcast goes into each recipient's inbox like any notification and to
 * their phone with the admin's text on it. Team members get it in PostScript
 * Team, everyone else (and the "all members" group) in PostScript: the same
 * account never gets one broadcast in both apps.
 */
import "server-only";
import { and, desc, eq, ilike, inArray, isNotNull, isNull, lte, lt, ne, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { pushCampaigns, pushTemplates, users } from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { canAccessAdminPanel, type Actor } from "@/lib/auth/rbac";
import { badRequest, conflict, forbidden, notFound } from "@/lib/errors";
import type { RequestMeta } from "@/services/auth";
import { notifyMany } from "@/services/notifications";

export const CAMPAIGN_GROUPS = ["team", "writers", "editors", "illustrators", "admins", "members"] as const;
export type CampaignGroup = (typeof CAMPAIGN_GROUPS)[number];

export const CAMPAIGN_GROUP_LABELS: Record<CampaignGroup, string> = {
  team: "Tüm ekip",
  writers: "Yazarlar",
  editors: "Editörler",
  illustrators: "Çizerler",
  admins: "Yöneticiler",
  members: "Tüm üyeler (PostScript uygulaması)",
};

function assertAdmin(actor: Actor): void {
  if (!canAccessAdminPanel(actor)) throw forbidden("Bildirim gönderimi yalnızca yöneticinindir.");
}

const reachable = () =>
  and(isNull(users.deletedAt), isNull(users.anonymizedAt), eq(users.isBanned, false), isNotNull(users.emailVerifiedAt));

const isStaff = () => or(inArray(users.role, ["writer", "editor", "admin"]), eq(users.isIllustrator, true));

function groupCondition(group: Exclude<CampaignGroup, "members">) {
  if (group === "writers") return eq(users.role, "writer");
  if (group === "editors") return inArray(users.role, ["editor", "admin"]);
  if (group === "admins") return eq(users.role, "admin");
  if (group === "illustrators") return eq(users.isIllustrator, true);
  return isStaff();
}

/* ------------------------------------------------------------------ */
/* Templates                                                           */
/* ------------------------------------------------------------------ */

const templateSchema = z.strictObject({
  id: z.uuid().optional().nullable(),
  name: z.string().trim().min(1, "Şablon adı gerekli.").max(80, "Şablon adı en fazla 80 karakter."),
  body: z.string().trim().min(1, "Şablon metni gerekli.").max(1000, "Metin en fazla 1000 karakter."),
});

export async function savePushTemplate(actor: Actor, raw: unknown, meta: RequestMeta) {
  assertAdmin(actor);
  const parsed = templateSchema.safeParse(raw);
  if (!parsed.success) throw badRequest("Şablon geçersiz.", z.flattenError(parsed.error).fieldErrors);
  const { id, name, body } = parsed.data;
  const now = new Date();
  let row;
  if (id) {
    [row] = await db.update(pushTemplates).set({ name, body, updatedAt: now }).where(eq(pushTemplates.id, id)).returning();
    if (!row) throw notFound("Şablon bulunamadı.");
  } else {
    [row] = await db.insert(pushTemplates).values({ name, body, createdBy: actor.id }).returning();
  }
  await writeAudit({ actorId: actor.id, action: id ? "push_template.updated" : "push_template.created", entityType: "push_templates", entityId: row!.id, ip: meta.ip });
  return row!;
}

export async function deletePushTemplate(actor: Actor, id: string, meta: RequestMeta): Promise<void> {
  assertAdmin(actor);
  if (!z.uuid().safeParse(id).success) throw notFound("Şablon bulunamadı.");
  const removed = await db.delete(pushTemplates).where(eq(pushTemplates.id, id)).returning({ id: pushTemplates.id });
  if (removed.length === 0) throw notFound("Şablon bulunamadı.");
  await writeAudit({ actorId: actor.id, action: "push_template.deleted", entityType: "push_templates", entityId: id, ip: meta.ip });
}

/* ------------------------------------------------------------------ */
/* Campaigns                                                           */
/* ------------------------------------------------------------------ */

export const campaignSchema = z
  .strictObject({
    body: z.string().trim().min(1, "Bildirim metni gerekli.").max(1000, "Metin en fazla 1000 karakter."),
    groups: z.array(z.enum(CAMPAIGN_GROUPS)).max(CAMPAIGN_GROUPS.length).default([]),
    userIds: z.array(z.uuid()).max(200, "En fazla 200 kişi seçilebilir.").default([]),
    /** Absent: send now. */
    scheduledAt: z.iso.datetime({ offset: true }).optional().nullable(),
  })
  .refine((value) => value.groups.length > 0 || value.userIds.length > 0, { message: "En az bir grup ya da kişi seçin.", path: ["groups"] });

function parseCampaign(raw: unknown, now: Date) {
  const parsed = campaignSchema.safeParse(raw);
  if (!parsed.success) throw badRequest("Bildirim geçersiz.", z.flattenError(parsed.error).fieldErrors);
  const scheduledAt = parsed.data.scheduledAt ? new Date(parsed.data.scheduledAt) : null;
  if (scheduledAt && scheduledAt.getTime() < now.getTime() - 60_000) {
    throw badRequest("Planlanan zaman geçmişte olamaz.", { scheduledAt: ["Planlanan zaman geçmişte olamaz."] });
  }
  return { ...parsed.data, groups: [...new Set(parsed.data.groups)], userIds: [...new Set(parsed.data.userIds)], scheduledAt };
}

/** Creates a broadcast; without a time it is sent before the call returns. */
export async function createPushCampaign(actor: Actor, raw: unknown, meta: RequestMeta, now: Date = new Date()) {
  assertAdmin(actor);
  const input = parseCampaign(raw, now);
  const [row] = await db
    .insert(pushCampaigns)
    .values({ body: input.body, groups: input.groups, userIds: input.userIds, scheduledAt: input.scheduledAt ?? now, createdBy: actor.id })
    .returning();
  await writeAudit({
    actorId: actor.id,
    action: input.scheduledAt ? "push_campaign.scheduled" : "push_campaign.created",
    entityType: "push_campaigns",
    entityId: row!.id,
    after: { groups: input.groups, users: input.userIds.length, scheduledAt: row!.scheduledAt.toISOString() },
    ip: meta.ip,
  });
  if (!input.scheduledAt) await sendCampaign(row!.id, now);
  const [fresh] = await db.select().from(pushCampaigns).where(eq(pushCampaigns.id, row!.id)).limit(1);
  return fresh!;
}

/** Only a broadcast still waiting for its minute can change. */
export async function updatePushCampaign(actor: Actor, id: string, raw: unknown, meta: RequestMeta, now: Date = new Date()) {
  assertAdmin(actor);
  const input = parseCampaign(raw, now);
  if (!input.scheduledAt) throw badRequest("Planlanmış bildirim için tarih ve saat gerekli.", { scheduledAt: ["Tarih ve saat gerekli."] });
  const [row] = await db
    .update(pushCampaigns)
    .set({ body: input.body, groups: input.groups, userIds: input.userIds, scheduledAt: input.scheduledAt, updatedAt: now })
    .where(and(eq(pushCampaigns.id, id), eq(pushCampaigns.status, "scheduled")))
    .returning();
  if (!row) throw conflict("Bu bildirim artık düzenlenemez: gönderilmiş ya da iptal edilmiş.");
  await writeAudit({ actorId: actor.id, action: "push_campaign.updated", entityType: "push_campaigns", entityId: id, after: { scheduledAt: row.scheduledAt.toISOString() }, ip: meta.ip });
  return row;
}

export async function cancelPushCampaign(actor: Actor, id: string, meta: RequestMeta): Promise<void> {
  assertAdmin(actor);
  const [row] = await db
    .update(pushCampaigns)
    .set({ status: "cancelled", updatedAt: new Date() })
    .where(and(eq(pushCampaigns.id, id), eq(pushCampaigns.status, "scheduled")))
    .returning({ id: pushCampaigns.id });
  if (!row) throw conflict("Bu bildirim artık iptal edilemez: gönderilmiş ya da iptal edilmiş.");
  await writeAudit({ actorId: actor.id, action: "push_campaign.cancelled", entityType: "push_campaigns", entityId: id, ip: meta.ip });
}

/** Who a broadcast reaches, split by the app each member hears it in. */
export async function campaignRecipients(groups: string[], userIds: string[]): Promise<{ team: string[]; reader: string[] }> {
  const team = new Set<string>();
  const reader = new Set<string>();
  if (groups.includes("members")) {
    for (const row of await db.select({ id: users.id }).from(users).where(reachable())) reader.add(row.id);
  }
  const teamGroups = groups.filter((group): group is Exclude<CampaignGroup, "members"> => group !== "members" && (CAMPAIGN_GROUPS as readonly string[]).includes(group));
  if (teamGroups.length > 0) {
    const rows = await db
      .select({ id: users.id })
      .from(users)
      .where(and(reachable(), or(...teamGroups.map(groupCondition))));
    for (const row of rows) if (!reader.has(row.id)) team.add(row.id);
  }
  if (userIds.length > 0) {
    const rows = await db
      .select({ id: users.id, role: users.role, isIllustrator: users.isIllustrator })
      .from(users)
      .where(and(reachable(), inArray(users.id, userIds)));
    for (const row of rows) {
      if (reader.has(row.id) || team.has(row.id)) continue;
      if (row.role !== "user" || row.isIllustrator) team.add(row.id);
      else reader.add(row.id);
    }
  }
  return { team: [...team], reader: [...reader] };
}

const STALE_SENDING_MS = 10 * 60_000;

/**
 * Sends one broadcast if this call wins its claim. A run that died while
 * sending leaves the row in `sending`; a later run picks it up again, and the
 * per-member claim keys stop anyone from getting it twice.
 */
async function sendCampaign(id: string, now: Date): Promise<boolean> {
  const [claimed] = await db
    .update(pushCampaigns)
    .set({ status: "sending", updatedAt: now })
    .where(
      and(
        eq(pushCampaigns.id, id),
        lte(pushCampaigns.scheduledAt, now),
        or(
          eq(pushCampaigns.status, "scheduled"),
          and(eq(pushCampaigns.status, "sending"), lt(pushCampaigns.updatedAt, new Date(now.getTime() - STALE_SENDING_MS))),
        ),
      ),
    )
    .returning();
  if (!claimed) return false;
  const { team, reader } = await campaignRecipients(claimed.groups, claimed.userIds);
  const title = claimed.body.split("\n")[0]!.slice(0, 120);
  const sentTeam = await notifyMany(team, { kind: "announcement.push", title, body: claimed.body, pushBody: claimed.body, dedupe: `campaign:${id}` });
  const sentReader = await notifyMany(reader, { kind: "editorial.push", title, body: claimed.body, pushBody: claimed.body, dedupe: `campaign:${id}` });
  await db
    .update(pushCampaigns)
    .set({ status: "sent", sentAt: new Date(), recipientCount: sentTeam.length + sentReader.length, updatedAt: new Date() })
    .where(eq(pushCampaigns.id, id));
  return true;
}

/** Every broadcast whose minute has come; called by the tick and the cron routes. */
export async function dispatchDueCampaigns(now: Date = new Date()): Promise<number> {
  const due = await db
    .select({ id: pushCampaigns.id })
    .from(pushCampaigns)
    .where(
      and(
        lte(pushCampaigns.scheduledAt, now),
        or(
          eq(pushCampaigns.status, "scheduled"),
          and(eq(pushCampaigns.status, "sending"), lt(pushCampaigns.updatedAt, new Date(now.getTime() - STALE_SENDING_MS))),
        ),
      ),
    )
    .limit(20);
  let sent = 0;
  for (const row of due) if (await sendCampaign(row.id, now)) sent += 1;
  return sent;
}

/* ------------------------------------------------------------------ */
/* The admin screen                                                    */
/* ------------------------------------------------------------------ */

export async function pushCampaignOverview(actor: Actor, search: string | null) {
  assertAdmin(actor);
  const [templates, scheduled, history] = await Promise.all([
    db.select({ id: pushTemplates.id, name: pushTemplates.name, body: pushTemplates.body }).from(pushTemplates).orderBy(pushTemplates.name),
    db.select().from(pushCampaigns).where(eq(pushCampaigns.status, "scheduled")).orderBy(pushCampaigns.scheduledAt),
    db.select().from(pushCampaigns).where(ne(pushCampaigns.status, "scheduled")).orderBy(desc(pushCampaigns.updatedAt)).limit(50),
  ]);
  const term = search?.trim().replaceAll(/[%_\\]/g, "").slice(0, 40) ?? "";
  const people =
    term.length >= 2
      ? await db
          .select({ id: users.id, displayName: users.displayName, username: users.username, role: users.role })
          .from(users)
          .where(and(reachable(), or(ilike(users.displayName, `%${term}%`), ilike(users.username, `%${term}%`))))
          .limit(20)
      : [];
  // The names of members already chosen in a scheduled broadcast, for its edit form
  const chosenIds = [...new Set(scheduled.flatMap((row) => row.userIds))];
  const chosen = chosenIds.length
    ? await db.select({ id: users.id, displayName: users.displayName, username: users.username, role: users.role }).from(users).where(inArray(users.id, chosenIds))
    : [];
  return {
    groups: CAMPAIGN_GROUPS.map((key) => ({ key, label: CAMPAIGN_GROUP_LABELS[key] })),
    templates,
    scheduled,
    history,
    people,
    chosen,
  };
}

/** Housekeeping: finished broadcasts and old claim keys go after a year (KVKK notice). */
export async function prunePushCampaigns(now: Date = new Date()): Promise<number> {
  const { notificationDedupe } = await import("@/db/schema");
  const cutoff = new Date(now.getTime() - 365 * 86_400_000);
  const campaigns = await db
    .delete(pushCampaigns)
    .where(and(inArray(pushCampaigns.status, ["sent", "cancelled"]), lt(pushCampaigns.updatedAt, cutoff)))
    .returning({ id: pushCampaigns.id });
  const keys = await db.delete(notificationDedupe).where(lt(notificationDedupe.createdAt, cutoff)).returning({ key: notificationDedupe.key });
  return campaigns.length + keys.length;
}
