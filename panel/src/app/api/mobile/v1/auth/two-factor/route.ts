/**
 * POST /api/mobile/v1/auth/two-factor — the code half (D-406), the same order
 * as the web: read the challenge, check the limit and the code, spend the
 * challenge last so two racing requests cannot both get a session.
 */
import { createSessionRecord } from "@/lib/auth/session";
import { handle, mobileMeta, privateJson, readJson } from "@/lib/mobile-api";
import { badRequest } from "@/lib/errors";
import { clearAttempts } from "@/lib/rate-limit";
import { checkLoginCodeLimit, consumeLoginChallenge, readLoginChallenge, verifyLoginCode } from "@/services/two-factor";
import { mobileMe } from "@/services/mobile";

const EXPIRED = "Doğrulama adımının süresi doldu, tekrar giriş yapın.";

export async function POST(request: Request) {
  return handle(async () => {
    const meta = mobileMeta(request);
    const body = (await readJson(request)) as { challenge?: unknown; code?: unknown };
    const challenge = typeof body.challenge === "string" ? body.challenge : "";
    const code = typeof body.code === "string" ? body.code : "";
    if (!challenge) throw badRequest(EXPIRED);

    const userId = await readLoginChallenge(challenge);
    if (!userId) throw badRequest(EXPIRED);
    await checkLoginCodeLimit(userId);
    if (!(await verifyLoginCode(userId, code, meta))) {
      throw badRequest("Kod doğrulanamadı.", { code: ["Kod doğrulanamadı."] });
    }
    if (!(await consumeLoginChallenge(challenge))) throw badRequest(EXPIRED);
    await clearAttempts("login_2fa", userId);

    const session = await createSessionRecord({ userId, ip: meta.ip, userAgent: meta.userAgent });
    return privateJson({
      status: "ok",
      token: session.rawToken,
      expiresAt: session.expiresAt.toISOString(),
      twoFactorSetupRequired: false,
      me: await mobileMe(userId),
    });
  });
}
