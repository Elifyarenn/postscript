/** POST /api/mobile/v1/auth/password-reset/confirm — sets the new password; every session ends (§5.3). */
import { handle, mobileMeta, privateJson, readJson } from "@/lib/mobile-api";
import { resetPassword } from "@/services/auth";

export async function POST(request: Request) {
  return handle(async () => {
    const body = (await readJson(request)) as { token?: unknown; password?: unknown };
    await resetPassword({ token: body.token, password: body.password }, mobileMeta(request));
    return privateJson({ ok: true });
  });
}
