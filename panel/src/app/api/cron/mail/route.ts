/**
 * GET /api/cron/mail — delivers what is due in the e-mail outbox (D-269).
 *
 * The Hobby plan runs Vercel Cron once a day, and the daily run already works
 * the queue. This route exists for a more frequent outside scheduler (any
 * service that can send the `CRON_SECRET` bearer header every few minutes),
 * which is what a bulk send of thousands needs to finish within the hour. It is
 * a webhook in the sense of the style rules, closed while `CRON_SECRET` is unset.
 */
import { NextResponse } from "next/server";
import { errorJson } from "@/lib/api";
import { isCronRequestAuthorised } from "@/lib/cron";
import { env } from "@/lib/env";
import { unauthorized } from "@/lib/errors";
import { processMailQueue } from "@/services/mail-queue";
import { announceOpenedIssueWindows } from "@/services/issue-mail";
import { remindOpenReports } from "@/services/reports";
import { checkPushReceipts, dispatchPendingPushes } from "@/services/push";
import { runNotificationTick } from "@/services/auto-notify";

// Two sends a second leave room for about 400 mails in one run
export const maxDuration = 300;

export async function GET(request: Request) {
  if (!isCronRequestAuthorised(request.headers.get("authorization"), env().CRON_SECRET)) {
    return errorJson(unauthorized("Zamanlanmış iş isteği doğrulanamadı."));
  }

  // A topic or delivery window that opened since the last run is queued first (D-270, D-272)
  const announced = await announceOpenedIssueWindows();
  // A report nearing its 24 hours: an outside scheduler running this every few
  // minutes is what makes the reminder timely; the daily run alone may be late (D-367)
  const reportReminders = await remindOpenReports();
  // Planned broadcasts and topic reminders whose minute has come (D-411)
  const notificationTick = await runNotificationTick();
  // Counts only: the response is kept in Vercel's logs
  const result = await processMailQueue({ budgetMs: 240_000, limit: 1000 });
  // The outside scheduler's frequent run also retries pushes and reads their
  // receipts (D-406). Mail is already done by now: a push failure (say, before
  // migration 0077 is applied) is reported here and must not fail the mail run
  let pushes: { sent: number; retrying: number; failed: number; delivered: number; receiptFailed: number } | { error: string };
  try {
    const sending = await dispatchPendingPushes({ limit: 500 });
    const receipts = await checkPushReceipts();
    pushes = { ...sending, delivered: receipts.delivered, receiptFailed: receipts.failed };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "push failed";
    pushes = { error: (reason.split(String.fromCharCode(10))[0] ?? "").slice(0, 120) };
  }
  return NextResponse.json({ ok: true, announced, reportReminders, notificationTick, pushes, ...result }, { headers: { "cache-control": "no-store" } });
}
