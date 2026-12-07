/** POST /api/mobile/v1/auth/resend-verification — same limit and bot check as the web form. */
import { handle, mobileMeta, privateJson, readJson } from "@/lib/mobile-api";
import { resendVerificationEmail } from "@/services/auth";

export async function POST(request: Request) {
  return handle(async () => {
    const body = (await readJson(request)) as { email?: unknown; botToken?: unknown };
    await resendVerificationEmail(
      typeof body.email === "string" ? body.email : "",
      mobileMeta(request),
      typeof body.botToken === "string" ? body.botToken : null,
    );
    return privateJson({ ok: true });
  });
}
