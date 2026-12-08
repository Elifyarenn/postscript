/**
 * POST /api/mobile/v1/team/actions/<area>.<action> — runs one panel action for
 * PostScript Team (D-409).
 *
 * The bearer session is resolved here, then the web panel's own action runs
 * inside the bearer scope: same role and 2FA checks, same validation, same
 * services and audit. Staff who have not proven the second factor act as
 * members (D-325), so every staff action refuses them. The body is a form
 * (multipart, for files) or JSON, whose fields become the form the action
 * reads; a redirect the action would send a browser to comes back as data.
 */
import { assertUsableSession, resolveSessionToken, withoutUnprovenStaffRights } from "@/lib/auth/session";
import { runWithBearer } from "@/lib/auth/bearer-scope";
import { bearerToken, handle, privateJson, readFormLimited, readJson, type Params } from "@/lib/mobile-api";
import { notFound, unauthorized } from "@/lib/errors";
import { TEAM_ACTIONS, TEAM_PREVIEWS } from "@/lib/team-actions";

/** As the web's server actions allow (next.config.ts), plus room for the form fields. */
const MAX_BODY = Math.round(4.5 * 1024 * 1024) + 64 * 1024;

/** JSON fields become form fields: arrays repeat the key, booleans read as checkboxes. */
function toFormData(body: Record<string, unknown>): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(body)) {
    const values = Array.isArray(value) ? value : [value];
    for (const item of values) {
      if (item === null || item === undefined) continue;
      if (typeof item === "boolean") {
        if (item) form.append(key, "on");
      } else {
        form.append(key, typeof item === "object" ? JSON.stringify(item) : String(item));
      }
    }
  }
  return form;
}

/** Next throws redirects; the location is the part a client needs, e.g. a new record's page. */
function redirectTarget(error: unknown): string | null {
  const digest = typeof error === "object" && error !== null ? (error as { digest?: unknown }).digest : undefined;
  if (typeof digest !== "string" || !digest.startsWith("NEXT_REDIRECT")) return null;
  return digest.split(";")[2] ?? null;
}

export async function POST(request: Request, { params }: Params<"name">) {
  return handle(async () => {
    const { name } = await params;
    const token = bearerToken(request);
    if (!token) throw unauthorized();
    const context = withoutUnprovenStaffRights(assertUsableSession(await resolveSessionToken(token)));

    if (Object.hasOwn(TEAM_PREVIEWS, name)) {
      const body = await readJson(request);
      const preview = TEAM_PREVIEWS[name as keyof typeof TEAM_PREVIEWS] as (input: Record<string, unknown>) => Promise<unknown>;
      const result = await runWithBearer(context, () => preview({ ...body, csrfToken: "" }));
      return privateJson({ ok: true, result });
    }

    const action = Object.hasOwn(TEAM_ACTIONS, name) ? TEAM_ACTIONS[name] : undefined;
    if (!action) throw notFound("Bu işlem bulunamadı.");
    const isForm = (request.headers.get("content-type") ?? "").startsWith("multipart/form-data");
    const form = isForm ? await readFormLimited(request, MAX_BODY) : toFormData(await readJson(request));

    try {
      const state = await runWithBearer(context, () => action(null, form));
      return privateJson({ ok: true, result: state ?? null, redirect: null });
    } catch (error) {
      const target = redirectTarget(error);
      if (target === null) throw error;
      return privateJson({ ok: true, result: null, redirect: target });
    }
  });
}
