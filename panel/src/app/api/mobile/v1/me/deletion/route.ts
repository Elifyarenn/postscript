/**
 * POST /api/mobile/v1/me/deletion — asks for deletion; the account is purged
 * 30 days later by the daily job (§5.4). DELETE cancels the request.
 */
import { handle, mobileMeta, privateJson, requireMobileAuth } from "@/lib/mobile-api";
import { cancelAccountDeletion, requestAccountDeletion } from "@/services/users";

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    await requestAccountDeletion({ ...user }, mobileMeta(request));
    return privateJson({ ok: true });
  });
}

export async function DELETE(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    await cancelAccountDeletion({ ...user });
    return privateJson({ ok: true });
  });
}
