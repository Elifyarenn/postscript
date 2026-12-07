/** POST /api/mobile/v1/moderation/reports/:id — remove or dismiss; the service audits the decision. */
import { revalidatePath } from "next/cache";
import { handle, mobileMeta, privateJson, readJson, requireMobileAuth, type Params } from "@/lib/mobile-api";
import { resolveReport } from "@/services/reports";

export async function POST(request: Request, { params }: Params<"id">) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const { id } = await params;
    const body = (await readJson(request)) as { decision?: unknown; note?: unknown };
    await resolveReport({ ...user }, { reportId: id, decision: body.decision, note: body.note ?? null }, mobileMeta(request));
    revalidatePath("/admin/community", "layout");
    revalidatePath("/social", "layout");
    return privateJson({ ok: true });
  });
}
