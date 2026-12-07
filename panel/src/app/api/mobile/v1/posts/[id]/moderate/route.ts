/** POST /api/mobile/v1/posts/:id/moderate — a moderator removes a post; audited by the service. */
import { revalidatePath } from "next/cache";
import { handle, mobileMeta, privateJson, requireMobileAuth, type Params } from "@/lib/mobile-api";
import { forbidden } from "@/lib/errors";
import { canModerateCommunity } from "@/lib/auth/rbac";
import { removePostAsModerator } from "@/services/posts";

export async function POST(request: Request, { params }: Params<"id">) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    if (!canModerateCommunity(user)) throw forbidden();
    const { id } = await params;
    await removePostAsModerator({ ...user }, id, mobileMeta(request));
    revalidatePath("/social", "layout");
    return privateJson({ ok: true });
  });
}
