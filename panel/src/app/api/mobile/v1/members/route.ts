/** GET /api/mobile/v1/members?q= — member search; the query is cut at 40 characters like the web. */
import { handle, privateJson, requireMobileAuth } from "@/lib/mobile-api";
import { searchMembers } from "@/services/social";

export async function GET(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const query = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 40);
    return privateJson({ members: query.trim() ? await searchMembers({ ...user }, query, 20) : [] });
  });
}
