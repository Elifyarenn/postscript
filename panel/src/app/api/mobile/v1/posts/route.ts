/** POST /api/mobile/v1/posts — a post or a reply; length, rate limit and moderation in the service. */
import { revalidatePath } from "next/cache";
import { handle, mobileMeta, privateJson, readJson, requireMobileAuth } from "@/lib/mobile-api";
import { createPost } from "@/services/posts";

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const body = (await readJson(request)) as Record<string, unknown>;
    const created = await createPost(
      { ...user },
      { body: body.body, replyToId: body.replyToId ?? null, communityId: body.communityId ?? null },
      mobileMeta(request),
    );
    revalidatePath("/social", "layout");
    return privateJson(created, 201);
  });
}
