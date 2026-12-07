/** GET /api/mobile/v1/moderation/reports?state=open|closed — the admin queue; 403 for everyone else. */
import { handle, privateJson, requireMobileAuth } from "@/lib/mobile-api";
import { listReports } from "@/services/reports";

export async function GET(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const state = new URL(request.url).searchParams.get("state") === "closed" ? "closed" : "open";
    return privateJson({ reports: await listReports({ ...user }, state, 100) });
  });
}
