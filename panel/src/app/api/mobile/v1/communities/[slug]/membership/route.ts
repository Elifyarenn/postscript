/** POST / DELETE /api/mobile/v1/communities/:slug/membership — idempotent on the service side. */
import { revalidatePath } from "next/cache";
import { handle, privateJson, requireMobileAuth, type Params } from "@/lib/mobile-api";
import { joinCommunity, leaveCommunity } from "@/services/communities";

async function run(request: Request, params: Params<"slug">["params"], on: boolean) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const { slug } = await params;
    await (on ? joinCommunity : leaveCommunity)({ ...user }, slug);
    revalidatePath("/social", "layout");
    return privateJson({ ok: true });
  });
}

export async function POST(request: Request, { params }: Params<"slug">) {
  return run(request, params, true);
}

export async function DELETE(request: Request, { params }: Params<"slug">) {
  return run(request, params, false);
}
