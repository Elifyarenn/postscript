/**
 * PATCH /api/mobile/v1/me/settings — the community settings, each through the
 * service the web settings page uses. Only the fields sent are changed; all
 * of them are validated before any is saved.
 */
import { revalidatePath } from "next/cache";
import { handle, mobileMeta, privateJson, readJson, requireMobileAuth } from "@/lib/mobile-api";
import { applyMobileSettings, mobileMe } from "@/services/mobile";

export async function PATCH(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const actor = { ...user };
    const body = await readJson(request);
    await applyMobileSettings(actor, body, mobileMeta(request));
    revalidatePath("/social", "layout");
    return privateJson({ me: await mobileMe(user.id) });
  });
}
