/**
 * GET /api/mobile/v1/members/:username — a member profile. Never the e-mail,
 * legal name or birth date; the magazine articles shown are only those an
 * editor assigned to this profile (D-402).
 */
import { handle, privateJson, requireMobileAuth, type Params } from "@/lib/mobile-api";
import { getProfile } from "@/services/social";
import { listProfileArticles } from "@/services/article-profiles";

export async function GET(request: Request, { params }: Params<"username">) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const { username } = await params;
    const { id: _id, ...profile } = await getProfile({ ...user }, username);
    const articles = await listProfileArticles(profile.username);
    return privateJson({ profile, articles });
  });
}
