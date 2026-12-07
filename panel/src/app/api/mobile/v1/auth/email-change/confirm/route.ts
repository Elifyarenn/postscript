/** POST /api/mobile/v1/auth/email-change/confirm — confirms a new address; every session ends (D-165). */
import { handle, mobileMeta, privateJson, readJson } from "@/lib/mobile-api";
import { confirmEmailChange } from "@/services/auth";

export async function POST(request: Request) {
  return handle(async () => {
    const body = (await readJson(request)) as { token?: unknown };
    await confirmEmailChange(typeof body.token === "string" ? body.token : "", mobileMeta(request));
    return privateJson({ ok: true });
  });
}
