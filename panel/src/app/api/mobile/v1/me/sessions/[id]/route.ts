/** DELETE /api/mobile/v1/me/sessions/:id — signs one of the member's own sessions out. */
import { z } from "zod";
import { revokeSession } from "@/lib/auth/session";
import { handle, privateJson, requireMobileAuth, type Params } from "@/lib/mobile-api";
import { notFound } from "@/lib/errors";
import { revokeDevicesOfSession } from "@/services/push";

export async function DELETE(request: Request, { params }: Params<"id">) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const { id } = await params;
    if (!z.uuid().safeParse(id).success) throw notFound("Oturum bulunamadı.");
    await revokeSession(user.id, id);
    await revokeDevicesOfSession(id, user.id);
    return privateJson({ ok: true });
  });
}
