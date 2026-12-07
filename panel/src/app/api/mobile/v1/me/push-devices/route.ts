/**
 * POST /api/mobile/v1/me/push-devices — registers this installation's Expo
 * token, bound to the calling session. DELETE — stops pushes to a token.
 */
import { handle, privateJson, readJson, requireMobileAuth } from "@/lib/mobile-api";
import { registerPushDevice, unregisterPushDevice } from "@/services/push";

export async function POST(request: Request) {
  return handle(async () => {
    const { user, sessionId } = await requireMobileAuth(request);
    return privateJson(await registerPushDevice({ ...user }, sessionId, await readJson(request)), 201);
  });
}

export async function DELETE(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const body = (await readJson(request)) as { token?: unknown };
    await unregisterPushDevice({ ...user }, body.token);
    return privateJson({ ok: true });
  });
}
