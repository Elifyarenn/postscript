/** GET /api/mobile/v1/magazine/authors/:slug — the public byline page; no personal data. */
import { handle, type Params } from "@/lib/mobile-api";
import { publicJson } from "@/lib/api";
import { notFound } from "@/lib/errors";
import { getPublicAuthor } from "@/services/public";

export async function GET(request: Request, { params }: Params<"slug">) {
  return handle(async () => {
    const author = await getPublicAuthor((await params).slug);
    if (!author) throw notFound("Yazar bulunamadı.");
    return publicJson({ author }, request);
  });
}
