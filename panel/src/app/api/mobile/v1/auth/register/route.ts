/**
 * POST /api/mobile/v1/auth/register — the same registration as the web
 * (D-067): nothing exists until the e-mailed link is followed, the role is
 * always `user`, and the Turnstile token is required once Turnstile is set up.
 * The app gets that token from the /mobil/dogrulama page in a web view.
 */
import { handle, mobileMeta, privateJson, readJson } from "@/lib/mobile-api";
import { register } from "@/services/auth";

export async function POST(request: Request) {
  return handle(async () => {
    const body = (await readJson(request)) as Record<string, unknown>;
    const { email } = await register(
      {
        email: body.email,
        password: body.password,
        displayName: body.displayName,
        birthDate: body.birthDate,
        kvkkConsent: body.kvkkConsent,
      },
      mobileMeta(request),
      typeof body.botToken === "string" ? body.botToken : null,
    );
    return privateJson({ email }, 201);
  });
}
