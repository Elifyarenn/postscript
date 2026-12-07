/**
 * GET /api/mobile/v1/anon — may this member write to the magazine's anonymous
 * box now, and if not, why. POST — sends; the separate publish consent is
 * checked again on the server (D-185).
 */
import { revalidatePath } from "next/cache";
import { handle, mobileMeta, privateJson, readJson, requireMobileAuth } from "@/lib/mobile-api";
import { getAnonComposeState, sendAnonMessage } from "@/services/anon-box";

export async function GET(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    return privateJson(await getAnonComposeState({ ...user }));
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const body = (await readJson(request)) as { body?: unknown; publishConsent?: unknown };
    await sendAnonMessage({ ...user }, { body: body.body, publishConsent: body.publishConsent }, mobileMeta(request));
    revalidatePath("/admin/community", "layout");
    return privateJson({ ok: true, message: "Mesajınız anonim olarak iletildi. Teşekkürler!" }, 201);
  });
}
