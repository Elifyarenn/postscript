/** GET /api/mobile/v1/magazine/issues/:number — an issue's contents; private or missing is 404. */
import { handle, type Params } from "@/lib/mobile-api";
import { publicJson } from "@/lib/api";
import { notFound } from "@/lib/errors";
import { getPublishedIssue } from "@/services/public";

export async function GET(request: Request, { params }: Params<"number">) {
  return handle(async () => {
    const number = Number((await params).number);
    if (!Number.isInteger(number) || number < 1 || number > 2_147_483_647) throw notFound("Sayı bulunamadı.");
    const issue = await getPublishedIssue(number);
    if (!issue) throw notFound("Sayı bulunamadı.");
    return publicJson({ issue }, request);
  });
}
