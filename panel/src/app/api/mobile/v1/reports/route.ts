/**
 * POST /api/mobile/v1/reports — reports a post, comment, message or member
 * (by `targetUsername`); duplicates are recognised.
 */
import { handle, mobileMeta, privateJson, readJson, requireMobileAuth } from "@/lib/mobile-api";
import { reportContent } from "@/services/reports";
import { memberIdForReport } from "@/services/mobile";

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const body = (await readJson(request)) as Record<string, unknown>;
    const targetId =
      body.targetType === "member" && "targetUsername" in body ? await memberIdForReport(body.targetUsername) : body.targetId;
    const result = await reportContent(
      { ...user },
      { targetType: body.targetType, targetId, category: body.category, reason: body.reason ?? null },
      mobileMeta(request),
    );
    return privateJson({
      duplicate: result.duplicate,
      message: result.duplicate
        ? "Bu içeriği zaten bildirdiniz; bildiriminiz inceleme sırasında."
        : "Bildiriminiz alındı. Yöneticiler en geç 24 saat içinde inceleyecek.",
    });
  });
}
