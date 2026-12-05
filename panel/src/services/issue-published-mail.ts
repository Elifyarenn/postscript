/**
 * "The issue is out" mail (D-398). Not sent on its own when the issue is
 * published: an admin presses the button once the issue is live, so the mail
 * never points at a page that is not open yet.
 */
import "server-only";
import { and, eq, isNotNull, isNull, notInArray } from "drizzle-orm";
import { db } from "@/db/client";
import { issues, users } from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { canManageIssues, type Actor } from "@/lib/auth/rbac";
import { env } from "@/lib/env";
import { conflict, forbidden, notFound } from "@/lib/errors";
import { TEST_WRITER_EMAILS } from "@/lib/test-accounts";
import { queueMails } from "@/services/mail-queue";
import * as templates from "@emails/templates";
import type { RequestMeta } from "./auth";

/** Members who can sign in and read: verified, not banned, not deleted. */
async function activeMembers() {
  return db
    .select({ id: users.id, email: users.email, displayName: users.displayName })
    .from(users)
    .where(
      and(
        isNull(users.deletedAt),
        isNotNull(users.emailVerifiedAt),
        eq(users.isBanned, false),
        notInArray(users.email, [...TEST_WRITER_EMAILS]),
      ),
    );
}

export async function countIssueMailRecipients(actor: Actor): Promise<number> {
  if (!canManageIssues(actor)) throw forbidden();
  return (await activeMembers()).length;
}

/**
 * Queues the mail to every active member. A second press queues nobody twice
 * (one dedupe key per issue and member), so a member who registered since
 * gets it and nobody else hears it again.
 */
export async function queueIssuePublishedMail(
  actor: Actor,
  issueId: string,
  meta: RequestMeta,
): Promise<{ queued: number; recipients: number }> {
  if (!canManageIssues(actor)) throw forbidden("Sayı duyurusunu yalnızca yönetici gönderebilir.");
  const [issue] = await db.select().from(issues).where(eq(issues.id, issueId)).limit(1);
  if (!issue) throw notFound("Sayı bulunamadı.");
  if (issue.status !== "published") {
    throw conflict("Sayı yayımlanmadan duyuru e-postası gönderilemez; önce sayının durumunu \"Yayınlandı\" yapın.");
  }

  const members = await activeMembers();
  const url = `${env().APP_URL}/magazine/issues/${issue.number}`;
  const queued = await queueMails(
    members.map((member) => ({
      to: member.email,
      ...templates.issuePublished({
        displayName: member.displayName,
        number: issue.number,
        title: issue.title,
        blurb: issue.blurb,
        url,
      }),
      dedupeKey: `issue_published:${issue.id}:${member.id}`,
    })),
  );

  await writeAudit({
    actorId: actor.id,
    action: "issue.published_mail_queued",
    entityType: "issues",
    entityId: issue.id,
    after: { number: issue.number, recipients: members.length, queued },
    ip: meta.ip,
  });
  return { queued, recipients: members.length };
}
