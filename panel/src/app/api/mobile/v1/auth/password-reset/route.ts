/** POST /api/mobile/v1/auth/password-reset — always the same answer, known address or not. */
import { handle, mobileMeta, privateJson, readJson } from "@/lib/mobile-api";
import { requestPasswordReset } from "@/services/auth";

export async function POST(request: Request) {
  return handle(async () => {
    const body = (await readJson(request)) as { email?: unknown };
    await requestPasswordReset({ email: body.email }, mobileMeta(request));
    return privateJson({ ok: true, message: "Adres kayıtlıysa şifre sıfırlama bağlantısı gönderildi." });
  });
}
