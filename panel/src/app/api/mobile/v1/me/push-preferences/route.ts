/** GET / PUT /api/mobile/v1/me/push-preferences — which events may reach the phone (D-406). */
import { handle, privateJson, readJson, requireMobileAuth } from "@/lib/mobile-api";
import { getPushPreferences, setPushPreferences } from "@/services/push";

export async function GET(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    return privateJson({ preferences: await getPushPreferences({ ...user }) });
  });
}

export async function PUT(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    return privateJson({ preferences: await setPushPreferences({ ...user }, await readJson(request)) });
  });
}
