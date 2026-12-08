/**
 * GET /api/mobile/v1/team/views/<name>?… — one panel page's data for
 * PostScript Team (D-409). The bearer session is resolved here; staff who have
 * not proven the second factor read as members (D-325), so every staff view
 * refuses them. The view itself runs the page's guard.
 */
import { assertUsableSession, resolveSessionToken, withoutUnprovenStaffRights } from "@/lib/auth/session";
import { runWithBearer } from "@/lib/auth/bearer-scope";
import { bearerToken, handle, mobileMeta, privateJson, type Params } from "@/lib/mobile-api";
import { notFound, unauthorized } from "@/lib/errors";
import { TEAM_VIEWS } from "@/lib/team-views";

export async function GET(request: Request, { params }: Params<"name">) {
  return handle(async () => {
    const { name } = await params;
    const view = Object.hasOwn(TEAM_VIEWS, name) ? TEAM_VIEWS[name] : undefined;
    if (!view) throw notFound("Bu ekran bulunamadı.");
    const token = bearerToken(request);
    if (!token) throw unauthorized();
    const context = withoutUnprovenStaffRights(assertUsableSession(await resolveSessionToken(token)));
    const data = await runWithBearer(context, () =>
      view({
        context,
        user: context.user,
        actor: { ...context.user },
        query: new URL(request.url).searchParams,
        meta: mobileMeta(request),
      }),
    );
    return privateJson(data);
  });
}
