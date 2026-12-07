/** POST /api/mobile/v1/me/email — mails a confirmation link to the new address. */
import { handle, mobileMeta, privateJson, readJson, requireMobileAuth } from "@/lib/mobile-api";
import { requestEmailChange } from "@/services/auth";

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    await requestEmailChange(user.id, await readJson(request), mobileMeta(request));
    return privateJson({ ok: true, message: "Yeni adrese bir doğrulama bağlantısı gönderildi." });
  });
}
