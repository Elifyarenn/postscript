/**
 * POST /api/mobile/v1/auth/login — the password half of a mobile sign-in (D-406).
 * With a second factor the answer is a five-minute challenge, never a session.
 */
import { createSessionRecord } from "@/lib/auth/session";
import { handle, mobileMeta, privateJson, readJson } from "@/lib/mobile-api";
import { verifyCredentials } from "@/services/auth";
import { createLoginChallenge } from "@/services/two-factor";
import { hasRole } from "@/lib/auth/rbac";
import { forbidden } from "@/lib/errors";
import { mobileMe } from "@/services/mobile";

export async function POST(request: Request) {
  return handle(async () => {
    const meta = mobileMeta(request);
    const body = (await readJson(request)) as { email?: unknown; password?: unknown };
    const outcome = await verifyCredentials({ email: body.email, password: body.password }, meta);

    if (outcome.user.totpEnabledAt !== null) {
      const challenge = await createLoginChallenge(outcome.user.id);
      return privateJson({ status: "two_factor", challenge });
    }
    if (outcome.user.emailVerifiedAt === null) {
      throw forbidden("Önce e-posta adresinizi doğrulamanız gerekiyor.");
    }

    const session = await createSessionRecord({ userId: outcome.user.id, ip: meta.ip, userAgent: meta.userAgent });
    return privateJson({
      status: "ok",
      token: session.rawToken,
      expiresAt: session.expiresAt.toISOString(),
      // Staff without the second factor sign in as members until they set it up (D-325)
      twoFactorSetupRequired: hasRole(outcome.user.role, "editor"),
      me: await mobileMe(outcome.user.id),
    });
  });
}
