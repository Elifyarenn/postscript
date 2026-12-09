/**
 * The App Store review account (D-413). Apple's reviewer needs a sign-in that
 * shows the Team app working without the second factor, which editors and
 * admins must have. So the account is a writer and nothing more: it goes
 * through the same promotion (eligibility checks, `role_changes` row, the
 * promoting admin's id) as any writer, holds one clearly labelled draft that
 * can never be published without the writer's own licence (D-268), and one
 * welcome notification. Removing it demotes it to a plain member and ends its
 * sessions; deleting the account stays the admin screen's job.
 */
import { randomInt } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { articles, issues, sessions, users } from "@/db/schema";
import { checkPasswordPolicy, hashPassword } from "@/lib/password";
import { isIssueClosed } from "@/lib/active-issue";
import { badRequest, conflict, forbidden } from "@/lib/errors";
import { canManageUsers } from "@/lib/auth/rbac";
import type { Actor } from "@/lib/auth/rbac";
import type { RequestMeta } from "@/services/auth";
import { changeRole, promoteToWriter } from "@/services/users";
import { createArticle } from "@/services/articles";
import { notify } from "@/services/notifications";

export const REVIEW_DISPLAY_NAME = "App Review";
export const REVIEW_DRAFT_TITLE = "Örnek taslak (App Store inceleme hesabı)";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/** A long random password that meets the panel's own policy. */
export function reviewPassword(): string {
  for (;;) {
    let value = "";
    for (let index = 0; index < 20; index += 1) value += ALPHABET[randomInt(ALPHABET.length)];
    // Every class the policy may ask for, so the loop ends on the first try in practice
    const candidate = `${value}-${randomInt(10)}Aa`;
    if (checkPasswordPolicy(candidate).ok) return candidate;
  }
}

export async function prepareReviewAccount(
  actor: Actor,
  input: { email: string },
  meta: RequestMeta,
): Promise<{ userId: string; password: string }> {
  if (!canManageUsers(actor)) throw forbidden("İnceleme hesabını yalnızca admin hazırlayabilir.");
  const email = input.email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw badRequest("E-posta adresi geçersiz.");
  const [existing] = await db.select().from(users).where(and(eq(users.email, email), isNull(users.deletedAt))).limit(1);
  // A run that stopped half way left our own review account: finish it (new
  // password, missing pieces). Any other account under this address is refused.
  if (existing && existing.displayName !== REVIEW_DISPLAY_NAME) {
    throw conflict("Bu e-postayla bir hesap zaten var; önce onu kaldırın ya da başka bir adres seçin.");
  }
  if (existing && (existing.role === "editor" || existing.role === "admin")) {
    throw conflict("Bu hesabın rolü inceleme hesabı için fazla yüksek.");
  }

  const password = reviewPassword();
  const now = new Date();
  const [created] = existing
    ? await db
        .update(users)
        .set({ passwordHash: await hashPassword(password), updatedAt: now })
        .where(eq(users.id, existing.id))
        .returning({ id: users.id })
    : await db
        .insert(users)
        .values({
          email,
          passwordHash: await hashPassword(password),
          displayName: REVIEW_DISPLAY_NAME,
          role: "user",
          // Created by an admin out of band: address and consent recorded like create-admin
          emailVerifiedAt: now,
          kvkkConsentAt: now,
          kvkkConsentVersion: 1,
          // A fixed adult date: the writer promotion checks age ≥ 18 like any other
          birthDate: "1990-01-01",
        })
        .returning({ id: users.id });
  const userId = created!.id;

  if (!existing || existing.role === "user") {
    await promoteToWriter(actor, userId, meta, "App Store inceleme hesabı (D-413)");
  }

  // The newest issue still open for articles; without one the account simply has no draft
  const open = (await db.select().from(issues).where(isNull(issues.deletedAt)).orderBy(desc(issues.number))).find((issue) => !isIssueClosed(issue));
  const hasDraft = (await db.select({ id: articles.id }).from(articles).where(and(eq(articles.authorId, userId), eq(articles.title, REVIEW_DRAFT_TITLE))).limit(1)).length > 0;
  if (open && !hasDraft) {
    await createArticle(
      actor,
      {
        title: REVIEW_DRAFT_TITLE,
        summary: "İnceleme için örnek içerik; yayımlanmaz.",
        bodyMarkdown:
          "Bu metin PostScript Team uygulamasının yazar ekranlarını göstermek için hazırlanmış örnek bir taslaktır.\n\nYazar metni düzenler, sürümler arasındaki farkı görür ve hazır olduğunda incelemeye gönderir. Editör notları ve kararlar bildirim olarak gelir.",
        authorId: userId,
        issueId: open.id,
      },
      meta,
    );
  }

  if (!existing) await notify({
    userId,
    kind: "editorial.push",
    title: "PostScript Team'e hoş geldiniz",
    body: "Bu bir örnek bildirimdir. Revizyon istekleri, kararlar ve duyurular burada görünür.",
    href: "/writer",
  });

  return { userId, password };
}

export async function removeReviewAccount(actor: Actor, input: { email: string }, meta: RequestMeta): Promise<void> {
  if (!canManageUsers(actor)) throw forbidden();
  const email = input.email.trim().toLowerCase();
  const [row] = await db.select().from(users).where(and(eq(users.email, email), isNull(users.deletedAt))).limit(1);
  if (!row) throw badRequest("Hesap bulunamadı.");
  if (row.displayName !== REVIEW_DISPLAY_NAME) throw conflict("Bu hesap inceleme hesabı değil; buradan kaldırılmaz.");
  if (row.role !== "user") await changeRole(actor, row.id, "user", meta, "App Store incelemesi bitti (D-413)");
  await db.delete(sessions).where(eq(sessions.userId, row.id));
}
