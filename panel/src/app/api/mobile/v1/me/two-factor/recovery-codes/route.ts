/** POST /api/mobile/v1/me/two-factor/recovery-codes — new codes, shown once and stored nowhere readable. */
import { handle, mobileMeta, privateJson, readJson, requireMobileAuth } from "@/lib/mobile-api";
import { regenerateRecoveryCodes } from "@/services/two-factor";

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const body = (await readJson(request)) as Record<string, unknown>;
    const codes = await regenerateRecoveryCodes(
      {
        userId: user.id,
        password: typeof body.password === "string" ? body.password : "",
        code: typeof body.code === "string" ? body.code : "",
      },
      mobileMeta(request),
    );
    return privateJson({ codes });
  });
}
