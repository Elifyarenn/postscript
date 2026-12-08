/**
 * GET /api/mobile/v1/team/files/<kind>/<id> — the panel's private files for
 * PostScript Team (D-409): prepared contracts and licence forms as PDF, the
 * licence acceptance PDF, media and drawings. The panel's own file routes run
 * inside the bearer scope, so their owner/admin checks decide; only these four
 * shapes and two admin exports are reachable.
 */
import { assertUsableSession, resolveSessionToken, withoutUnprovenStaffRights } from "@/lib/auth/session";
import { runWithBearer } from "@/lib/auth/bearer-scope";
import { bearerToken, handle } from "@/lib/mobile-api";
import { notFound, unauthorized } from "@/lib/errors";
import { GET as contributorDocumentPdf } from "@/app/api/contributor-documents/[id]/pdf/route";
import { GET as licencePdf } from "@/app/api/licence-acceptances/[id]/pdf/route";
import { GET as mediaFile } from "@/app/api/media/[id]/route";
import { GET as illustrationFile } from "@/app/api/illustrations/[id]/route";
import { GET as issuePageMedia } from "@/app/api/issue-pages/[id]/media/[mediaId]/route";
import { GET as auditCsv } from "@/app/api/admin/audit.csv/route";
import { GET as teamMemberships } from "@/app/api/admin/team-memberships.json/route";

/** Admin exports without an id: `export/audit.csv` (keeps the filter query) and `export/team-memberships.json`. */
const EXPORTS: Record<string, (request: Request) => Promise<Response>> = {
  "audit.csv": (request) => auditCsv(request),
  "team-memberships.json": () => teamMemberships(),
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const FILES: Record<string, (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>> = {
  "contributor-document": contributorDocumentPdf,
  licence: licencePdf,
  media: mediaFile,
  illustration: illustrationFile,
};

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return handle(async () => {
    const { path } = await params;
    const [kind, id, ...rest] = path;
    // A page picture is addressed by its page and its media: issue-page/<pageId>/<mediaId>
    if (kind === "issue-page") {
      const [mediaId, ...more] = rest;
      if (!id || !UUID.test(id) || !mediaId || !UUID.test(mediaId) || more.length > 0) throw notFound();
      const token = bearerToken(request);
      if (!token) throw unauthorized();
      const context = withoutUnprovenStaffRights(assertUsableSession(await resolveSessionToken(token)));
      const inner = new Request(request.url, { headers: request.headers });
      return runWithBearer(context, () => issuePageMedia(inner, { params: Promise.resolve({ id, mediaId }) }));
    }
    if (kind === "export") {
      const exporter = id && Object.hasOwn(EXPORTS, id) ? EXPORTS[id] : undefined;
      if (!exporter || rest.length > 0) throw notFound();
      const token = bearerToken(request);
      if (!token) throw unauthorized();
      const context = withoutUnprovenStaffRights(assertUsableSession(await resolveSessionToken(token)));
      return runWithBearer(context, () => exporter(new Request(request.url, { headers: request.headers })));
    }
    const file = kind && Object.hasOwn(FILES, kind) ? FILES[kind] : undefined;
    if (!file || !id || !UUID.test(id) || rest.length > 0) throw notFound();
    const token = bearerToken(request);
    if (!token) throw unauthorized();
    const context = withoutUnprovenStaffRights(assertUsableSession(await resolveSessionToken(token)));
    // The inner route keeps its query string (`?w=` sizes for media)
    const inner = new Request(request.url, { headers: request.headers });
    return runWithBearer(context, () => file(inner, { params: Promise.resolve({ id }) }));
  });
}
