/**
 * PATCH /api/mobile/v1/me/settings — the community settings, each through the
 * service the web settings page uses. Only the fields sent are changed.
 */
import { revalidatePath } from "next/cache";
import { handle, mobileMeta, privateJson, readJson, requireMobileAuth } from "@/lib/mobile-api";
import { setBio, setInterests, setUsername } from "@/services/social";
import { setDirectMessagePolicy, setReadReceipts } from "@/services/direct-messages";
import { mobileMe } from "@/services/mobile";

export async function PATCH(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const actor = { ...user };
    const body = (await readJson(request)) as Record<string, unknown>;
    if ("username" in body) await setUsername(actor, { username: body.username }, mobileMeta(request));
    if ("interests" in body) await setInterests(actor, { interests: body.interests });
    if ("bio" in body) await setBio(actor, { bio: body.bio });
    if ("dmPolicy" in body) await setDirectMessagePolicy(actor, { dmPolicy: body.dmPolicy });
    if ("readReceipts" in body) await setReadReceipts(actor, { enabled: body.readReceipts });
    revalidatePath("/social", "layout");
    return privateJson({ me: await mobileMe(user.id) });
  });
}
