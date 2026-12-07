/** POST /api/mobile/v1/me/two-factor/enable — every session ends afterwards, this one too. */
import { handle, mobileMeta, privateJson, readJson, requireMobileAuth } from "@/lib/mobile-api";
import { enableTotp } from "@/services/two-factor";

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const body = (await readJson(request)) as Record<string, unknown>;
    await enableTotp(
      {
        userId: user.id,
        password: typeof body.password === "string" ? body.password : "",
        pendingSecret: typeof body.pendingSecret === "string" ? body.pendingSecret : "",
        code: typeof body.code === "string" ? body.code : "",
      },
      mobileMeta(request),
    );
    return privateJson({ ok: true, signedOut: true });
  });
}
