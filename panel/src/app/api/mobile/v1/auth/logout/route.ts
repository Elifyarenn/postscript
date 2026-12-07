/** POST /api/mobile/v1/auth/logout — ends this session and silences its pushes (D-406). */
import { revokeSessionToken, resolveSessionToken } from "@/lib/auth/session";
import { bearerToken, handle, privateJson } from "@/lib/mobile-api";
import { revokeDevicesOfSession } from "@/services/push";

export async function POST(request: Request) {
  return handle(async () => {
    const token = bearerToken(request);
    if (token) {
      const context = await resolveSessionToken(token);
      if (context) await revokeDevicesOfSession(context.sessionId);
      await revokeSessionToken(token);
    }
    // Idempotent: signing out twice is not an error the app has to handle
    return privateJson({ ok: true });
  });
}
