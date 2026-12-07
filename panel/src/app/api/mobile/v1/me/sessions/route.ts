/**
 * GET /api/mobile/v1/me/sessions — open sessions, this one marked.
 * POST — signs every other session out.
 */
import { listSessions, revokeAllSessions } from "@/lib/auth/session";
import { handle, privateJson, requireMobileAuth } from "@/lib/mobile-api";

export async function GET(request: Request) {
  return handle(async () => {
    const { user, sessionId } = await requireMobileAuth(request);
    const rows = await listSessions(user.id);
    return privateJson({
      sessions: rows.map((row) => ({
        id: row.id,
        userAgent: row.userAgent,
        // Only the first part of the address, and only to its owner
        ipHint: row.ip ? row.ip.split(/[.:]/).slice(0, 2).join(".") + ".…" : null,
        lastSeenAt: row.lastSeenAt,
        createdAt: row.createdAt,
        current: row.id === sessionId,
      })),
    });
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const { user, sessionId } = await requireMobileAuth(request);
    await revokeAllSessions(user.id, sessionId);
    return privateJson({ ok: true });
  });
}
