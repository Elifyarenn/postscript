/**
 * GET / PUT /api/mobile/v1/me/push-preferences — which events may reach the
 * phone (D-406). `?app=team` reads and writes PostScript Team's own switches,
 * leaving the reader app's untouched (D-409).
 */
import { handle, privateJson, readJson, requireMobileAuth } from "@/lib/mobile-api";
import { getPushPreferences, getTeamPushPreferences, setPushPreferences, setTeamPushPreferences } from "@/services/push";

const isTeam = (request: Request) => new URL(request.url).searchParams.get("app") === "team";

export async function GET(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    return privateJson({ preferences: isTeam(request) ? await getTeamPushPreferences({ ...user }) : await getPushPreferences({ ...user }) });
  });
}

export async function PUT(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const body = await readJson(request);
    return privateJson({
      preferences: isTeam(request) ? await setTeamPushPreferences({ ...user }, body) : await setPushPreferences({ ...user }, body),
    });
  });
}
