/**
 * GET /api/mobile/v1/me/two-factor — whether it is on and how many recovery codes are left.
 * POST — a fresh secret to scan; like the web form, the secret stays with the
 * client until a valid code proves it was scanned (enable below).
 */
import { handle, privateJson, requireMobileAuth } from "@/lib/mobile-api";
import { countRecoveryCodesLeft, generateTotpSecret, otpauthUri } from "@/services/two-factor";
import { hasRole } from "@/lib/auth/rbac";
import { resolveRealRole } from "@/services/mobile";

export async function GET(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const role = await resolveRealRole(user.id);
    return privateJson({
      enabled: user.totpEnabled,
      required: hasRole(role, "editor"),
      recoveryCodesLeft: user.totpEnabled ? await countRecoveryCodesLeft(user.id) : 0,
    });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const secret = generateTotpSecret();
    return privateJson({ secret, otpauthUri: otpauthUri(secret, user.email) });
  });
}
