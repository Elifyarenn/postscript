/** GET /api/mobile/v1/magazine/categories — the categories published articles actually use, with counts. */
import { handle } from "@/lib/mobile-api";
import { publicJson } from "@/lib/api";
import { listCategoryCounts } from "@/services/public";

export async function GET(request: Request) {
  return handle(async () => publicJson({ categories: await listCategoryCounts() }, request));
}
