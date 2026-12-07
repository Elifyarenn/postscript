/** POST /api/mobile/v1/me/kvkk — the member read the current KVKK notice (D-104). */
import { handle, mobileMeta, privateJson, readJson, requireMobileAuth } from "@/lib/mobile-api";
import { acknowledgeKvkkNotice } from "@/services/kvkk";

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const body = (await readJson(request)) as { version?: unknown };
    await acknowledgeKvkkNotice({ ...user }, String(body.version ?? ""), mobileMeta(request));
    return privateJson({ ok: true });
  });
}
