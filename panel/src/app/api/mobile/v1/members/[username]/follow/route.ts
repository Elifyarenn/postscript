/** POST / DELETE /api/mobile/v1/members/:username/follow — idempotent on the service side. */
import { revalidatePath } from "next/cache";
import { handle, privateJson, requireMobileAuth, type Params } from "@/lib/mobile-api";
import { followMember, unfollowMember } from "@/services/social";

async function run(request: Request, params: Params<"username">["params"], on: boolean) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const { username } = await params;
    await (on ? followMember : unfollowMember)({ ...user }, username);
    revalidatePath("/social", "layout");
    return privateJson({ ok: true });
  });
}

export async function POST(request: Request, { params }: Params<"username">) {
  return run(request, params, true);
}

export async function DELETE(request: Request, { params }: Params<"username">) {
  return run(request, params, false);
}
