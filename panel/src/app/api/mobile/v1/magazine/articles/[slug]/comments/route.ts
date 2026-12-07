/** POST /api/mobile/v1/magazine/articles/:slug/comments — a reader comment, moderated by the service. */
import { revalidatePath } from "next/cache";
import { handle, mobileMeta, privateJson, readJson, requireMobileAuth, type Params } from "@/lib/mobile-api";
import { notFound } from "@/lib/errors";
import { addCommunityComment } from "@/services/community";
import { publishedArticleIdBySlug } from "@/services/public";

export async function POST(request: Request, { params }: Params<"slug">) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const { slug } = await params;
    const articleId = await publishedArticleIdBySlug(slug);
    if (!articleId) throw notFound("Yazı bulunamadı.");
    const body = (await readJson(request)) as { body?: unknown };
    const comment = await addCommunityComment({ ...user }, { articleId, body: body.body }, mobileMeta(request));
    revalidatePath(`/magazine/articles/${slug}`);
    return privateJson({ id: comment.id }, 201);
  });
}
