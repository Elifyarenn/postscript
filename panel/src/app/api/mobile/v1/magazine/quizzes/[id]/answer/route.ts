/** POST /api/mobile/v1/magazine/quizzes/:id/answer — scored on the server; the key never leaves it. */
import { handle, optionalMobileAuth, privateJson, readJson, type Params } from "@/lib/mobile-api";
import { badRequest } from "@/lib/errors";
import { answerQuiz } from "@/services/issue-quizzes";
import { quizAnswerSchema } from "@/lib/issue-quiz";

export async function POST(request: Request, { params }: Params<"id">) {
  return handle(async () => {
    const { id } = await params;
    const body = (await readJson(request)) as { answers?: unknown };
    const parsed = quizAnswerSchema.safeParse(body.answers);
    if (!parsed.success) throw badRequest("Cevaplar geçersiz.");
    const context = await optionalMobileAuth(request);
    return privateJson({ result: await answerQuiz(context ? { ...context.user } : null, id, parsed.data) });
  });
}
