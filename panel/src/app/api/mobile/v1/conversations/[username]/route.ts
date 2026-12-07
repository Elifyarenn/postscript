/**
 * GET /api/mobile/v1/conversations/:username — opens the conversation (marks
 * it read, as the web page does). POST sends a message; DELETE hides the
 * history for this member only — the other side keeps theirs.
 */
import { revalidatePath } from "next/cache";
import { handle, mobileMeta, privateJson, readJson, requireMobileAuth, type Params } from "@/lib/mobile-api";
import { clearConversation, openConversation, sendDirectMessage } from "@/services/direct-messages";

export async function GET(request: Request, { params }: Params<"username">) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const { username } = await params;
    return privateJson({ conversation: await openConversation({ ...user }, username) });
  });
}

export async function POST(request: Request, { params }: Params<"username">) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const { username } = await params;
    const body = (await readJson(request)) as { body?: unknown };
    const sent = await sendDirectMessage({ ...user }, { username, body: body.body }, mobileMeta(request));
    revalidatePath("/social/messages", "layout");
    return privateJson({ id: sent.id }, 201);
  });
}

export async function DELETE(request: Request, { params }: Params<"username">) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const { username } = await params;
    await clearConversation({ ...user }, username);
    return privateJson({ ok: true });
  });
}
