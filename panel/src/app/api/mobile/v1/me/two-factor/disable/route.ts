/** POST /api/mobile/v1/me/two-factor/disable — password and a second factor (a recovery code counts). */
import { handle, mobileMeta, privateJson, readJson, requireMobileAuth } from "@/lib/mobile-api";
import { disableTotp } from "@/services/two-factor";

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const body = (await readJson(request)) as Record<string, unknown>;
    await disableTotp(
      {
        userId: user.id,
        password: typeof body.password === "string" ? body.password : "",
        code: typeof body.code === "string" ? body.code : "",
      },
      mobileMeta(request),
    );
    return privateJson({ ok: true });
  });
}
