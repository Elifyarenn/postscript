/** GET /api/mobile/v1/conversations — the member's conversations, newest first, with unread counts. */
import { handle, privateJson, requireMobileAuth } from "@/lib/mobile-api";
import { listConversations } from "@/services/direct-messages";

export async function GET(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    return privateJson({ conversations: await listConversations({ ...user }, 50) });
  });
}
