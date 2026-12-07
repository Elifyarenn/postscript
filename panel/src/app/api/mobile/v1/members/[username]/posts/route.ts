/** GET /api/mobile/v1/members/:username/posts?tab=posts|replies|favorites&page= — likes only to the owner (D-090). */
import { handle, intParam, privateJson, requireMobileAuth, type Params } from "@/lib/mobile-api";
import { listProfileFeed, type ProfileTab } from "@/services/posts";
import { toPostDto } from "@/services/mobile";

const TABS: ProfileTab[] = ["posts", "replies", "favorites"];

export async function GET(request: Request, { params }: Params<"username">) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const { username } = await params;
    const raw = new URL(request.url).searchParams.get("tab") ?? "posts";
    const tab = (TABS as string[]).includes(raw) ? (raw as ProfileTab) : "posts";
    const feed = await listProfileFeed({ ...user }, username, tab, intParam(request, "page", 1, 1, 10_000), 15);
    return privateJson({ posts: feed.posts.map(toPostDto), page: feed.page, pageCount: feed.pageCount });
  });
}
