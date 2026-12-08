/**
 * POST /api/mobile/v1/team/issue-pages/<issueId> — one delivered page picture
 * from PostScript Team (D-410). The panel takes these through a route handler,
 * not an action (D-240), so the bridge runs that same handler inside the
 * bearer scope: its admin role check and the service's byte checks decide.
 */
import { assertUsableSession, resolveSessionToken, withoutUnprovenStaffRights } from "@/lib/auth/session";
import { runWithBearer } from "@/lib/auth/bearer-scope";
import { bearerToken, handle } from "@/lib/mobile-api";
import { badRequest, notFound, unauthorized } from "@/lib/errors";
import { POST as uploadPage } from "@/app/api/editor/issues/[id]/pages/route";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// Vercel refuses a body over 4.5 MB before our code runs; say so in Turkish first
const MAX_BODY = 4.5 * 1024 * 1024 + 64 * 1024;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await params;
    if (!UUID.test(id)) throw notFound();
    const token = bearerToken(request);
    if (!token) throw unauthorized();
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) throw badRequest("Dosya çok büyük (en fazla 4,5 MB).");
    const context = withoutUnprovenStaffRights(assertUsableSession(await resolveSessionToken(token)));
    return runWithBearer(context, () => uploadPage(request, { params: Promise.resolve({ id }) }));
  });
}
