/** GET /api/mobile/v1/magazine/issues — the public archive, newest first. */
import { handle } from "@/lib/mobile-api";
import { publicJson } from "@/lib/api";
import { listPublishedIssues } from "@/services/public";

export async function GET(request: Request) {
  return handle(async () => publicJson({ issues: await listPublishedIssues() }, request));
}
