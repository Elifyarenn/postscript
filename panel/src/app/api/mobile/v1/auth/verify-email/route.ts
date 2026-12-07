/**
 * POST /api/mobile/v1/auth/verify-email — follows the e-mailed link inside the
 * app. A new account needs the password typed at registration (D-325); no
 * session is opened here, the app signs in afterwards.
 */
import { handle, mobileMeta, privateJson, readJson } from "@/lib/mobile-api";
import { verifyEmail } from "@/services/auth";

export async function POST(request: Request) {
  return handle(async () => {
    const body = (await readJson(request)) as { token?: unknown; password?: unknown };
    await verifyEmail(
      typeof body.token === "string" ? body.token : "",
      mobileMeta(request),
      typeof body.password === "string" ? body.password : null,
    );
    return privateJson({ ok: true });
  });
}
