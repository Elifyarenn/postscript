/** POST / DELETE /api/mobile/v1/posts/:id/repost — idempotent on the service side. */
import { revalidatePath } from "next/cache";
import { handle, privateJson, requireMobileAuth, type Params } from "@/lib/mobile-api";
import { repostPost, unrepostPost } from "@/services/posts";

async function run(request: Request, params: Params<"id">["params"], on: boolean) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const { id } = await params;
    await (on ? repostPost : unrepostPost)({ ...user }, id);
    revalidatePath("/social", "layout");
    return privateJson({ ok: true });
  });
}

export async function POST(request: Request, { params }: Params<"id">) {
  return run(request, params, true);
}

export async function DELETE(request: Request, { params }: Params<"id">) {
  return run(request, params, false);
}
