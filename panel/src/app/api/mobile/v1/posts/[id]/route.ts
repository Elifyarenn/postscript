/** GET /api/mobile/v1/posts/:id — the post, what it answers and its replies. DELETE — the author removes it. */
import { revalidatePath } from "next/cache";
import { handle, privateJson, requireMobileAuth, type Params } from "@/lib/mobile-api";
import { deleteOwnPost, getPostThread } from "@/services/posts";
import { toPostDto } from "@/services/mobile";

export async function GET(request: Request, { params }: Params<"id">) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const { id } = await params;
    const thread = await getPostThread({ ...user }, id);
    return privateJson({
      post: toPostDto(thread.post),
      parent: thread.parent ? toPostDto(thread.parent) : null,
      replies: thread.replies.map(toPostDto),
    });
  });
}

export async function DELETE(request: Request, { params }: Params<"id">) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const { id } = await params;
    await deleteOwnPost({ ...user }, id);
    revalidatePath("/social", "layout");
    return privateJson({ ok: true });
  });
}
