/**
 * App Store inceleme hesabı (D-413).
 *
 *   pnpm review-account -- --email appreview@example.com --by admin@example.com
 *   pnpm review-account -- --email appreview@example.com --by admin@example.com --remove
 *
 * Writes the new password to `.review-account-credentials.txt` (git-ignored)
 * rather than the terminal, like the admin credentials; it is stored nowhere
 * else. Give it to Apple in App Store Connect > App Review Information, delete
 * the file, and remove the account after the review.
 */
import { writeFileSync } from "node:fs";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { MemoryMailAdapter, setMailAdapter } from "@/lib/mail/transport";
import { prepareReviewAccount, removeReviewAccount } from "@/services/review-account";
import { runScript } from "./_bootstrap";

function arg(name: string): string | null {
  const index = process.argv.indexOf(`--${name}`);
  const value = index >= 0 ? process.argv[index + 1] : undefined;
  return value && !value.startsWith("--") ? value : null;
}

runScript(async () => {
  const email = arg("email");
  const by = arg("by");
  if (!email || !by) {
    console.error("Usage: pnpm review-account -- --email <review address> --by <admin email> [--remove]");
    process.exit(1);
  }
  const [admin] = await db.select().from(users).where(and(eq(users.email, by.toLowerCase()), isNull(users.deletedAt))).limit(1);
  if (!admin || admin.role !== "admin") {
    console.error(`${by} is not an administrator.`);
    process.exit(1);
  }
  const meta = { ip: null, userAgent: "review-account CLI" };
  // The review mailbox needs no "you are a writer now" mail, and a laptop's
  // .env points at a local mail server that is not there
  setMailAdapter(new MemoryMailAdapter());
  if (process.argv.includes("--remove")) {
    await removeReviewAccount({ ...admin }, { email }, meta);
    console.log(`${email}: demoted to member, sessions ended. Delete it from /admin/users when done.`);
    return;
  }
  const { password } = await prepareReviewAccount({ ...admin }, { email }, meta);
  writeFileSync(".review-account-credentials.txt", `App Review hesabı
E-posta: ${email}
Şifre: ${password}
`, { mode: 0o600 });
  console.log(`Review account ready: ${email}. Password written to .review-account-credentials.txt`);
});
