/** POST /api/mobile/v1/me/password — every other session ends; this one stays (§5.3). */
import { handle, mobileMeta, privateJson, readJson, requireMobileAuth } from "@/lib/mobile-api";
import { badRequest } from "@/lib/errors";
import { changePassword } from "@/services/auth";

export async function POST(request: Request) {
  return handle(async () => {
    const { user, sessionId } = await requireMobileAuth(request);
    const body = (await readJson(request)) as { currentPassword?: unknown; newPassword?: unknown; confirmPassword?: unknown };
    const next = typeof body.newPassword === "string" ? body.newPassword : "";
    if (next !== body.confirmPassword) {
      throw badRequest("Yeni şifreler eşleşmiyor.", { confirmPassword: ["Yeni şifreler eşleşmiyor."] });
    }
    await changePassword(
      user.id,
      typeof body.currentPassword === "string" ? body.currentPassword : "",
      next,
      mobileMeta(request),
      sessionId,
    );
    return privateJson({ ok: true });
  });
}
