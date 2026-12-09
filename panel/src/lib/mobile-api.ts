/**
 * The mobile API's request plumbing (D-406).
 *
 * The app holds the raw session token in the OS keystore and sends it as
 * `Authorization: Bearer …`. A bearer header is never sent by a browser on its
 * own, so these routes need no CSRF token; for the same reason they ignore the
 * `ps_session` cookie entirely, otherwise a cross-site page could drive them
 * with a visitor's cookie. The token resolves through the very function the
 * cookie uses (`resolveSessionToken`), so revocation, idle and expiry rules are
 * one rule.
 *
 * Handlers stay thin: parse, authorise, call a service, answer. Every answer is
 * `no-store` unless it is public magazine data.
 */
import "server-only";
import { NextResponse } from "next/server";
import type { Role } from "@/db/schema";
import { errorJson } from "@/lib/api";
import {
  assertSessionRole,
  assertUsableSession,
  resolveSessionToken,
  withoutUnprovenStaffRights,
  type AuthContext,
} from "@/lib/auth/session";
import { badRequest, unauthorized } from "@/lib/errors";
import { parseCursor, type PageCursor } from "@/lib/page-cursor";
import type { RequestMeta } from "@/services/auth";

export const MOBILE_API_VERSION = 1;

/** The raw bearer token, or null. Never logged. */
export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer ([A-Za-z0-9_-]{16,200})$/.exec(header.trim());
  return match ? match[1]! : null;
}

/**
 * The caller, or null. Invalid tokens, and accounts the strict check would
 * refuse (banned, e-mail unverified), read as anonymous: public data stays
 * public, but nothing member-only leaks through the optional path.
 */
export async function optionalMobileAuth(request: Request): Promise<AuthContext | null> {
  const token = bearerToken(request);
  if (!token) return null;
  const context = await resolveSessionToken(token);
  if (!context) return null;
  try {
    return withoutUnprovenStaffRights(assertUsableSession(context));
  } catch {
    return null;
  }
}

/**
 * `requireAuth` for the app. Staff who have not proven the second factor act
 * as members, as on the file routes (D-325).
 */
export async function requireMobileAuth(request: Request): Promise<AuthContext> {
  const token = bearerToken(request);
  if (!token) throw unauthorized();
  return withoutUnprovenStaffRights(assertUsableSession(await resolveSessionToken(token)));
}

/** `requireRole` for the app, with the same 2FA rule for editor and admin. */
export async function requireMobileRole(request: Request, minimum: Role): Promise<AuthContext> {
  const token = bearerToken(request);
  if (!token) throw unauthorized();
  return assertSessionRole(assertUsableSession(await resolveSessionToken(token)), minimum);
}

/** IP and user agent, as `requestMetadata` reads them for the web. */
export function mobileMeta(request: Request): RequestMeta {
  const forwarded = request.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() ?? request.headers.get("x-real-ip") ?? null;
  return { ip, userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null };
}

/**
 * The body's bytes, refused past `max` while reading: the declared length is
 * only a first check, a missing or false header cannot make the server buffer
 * more than the limit.
 */
export async function readBodyLimited(request: Request, max: number): Promise<Uint8Array<ArrayBuffer>> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > max) throw badRequest("İstek gövdesi çok büyük.");
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => {});
      throw badRequest("İstek gövdesi çok büyük.");
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

export const MAX_JSON_BYTES = 65_536;

/**
 * The JSON body as an object, or 400. Bodies are small: anything above 64 KiB
 * is refused. Every mobile endpoint takes an object, so `null` or an array is
 * a bad request here rather than a crash in the handler.
 */
export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const bytes = await readBodyLimited(request, MAX_JSON_BYTES);
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw badRequest("Geçersiz JSON gövdesi.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw badRequest("Geçersiz istek gövdesi.");
  return parsed as Record<string, unknown>;
}

/** A multipart body, capped at `max` bytes before it is parsed. */
export async function readFormLimited(request: Request, max: number): Promise<FormData> {
  const bytes = await readBodyLimited(request, max);
  try {
    return await new Response(bytes, { headers: { "content-type": request.headers.get("content-type") ?? "" } }).formData();
  } catch {
    throw badRequest("Form verisi okunamadı.");
  }
}

/** A private answer: never cached by anyone. */
export function privateJson(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: { "cache-control": "private, no-store" } });
}

/** Runs a handler and turns every thrown `AppError` into the shared error body. */
export async function handle(run: () => Promise<Response>): Promise<Response> {
  // Planned broadcasts and reminders ride on app traffic between cron runs (D-411)
  void import("@/services/auto-notify").then((module) => module.maybeRunNotificationTick()).catch(() => {});
  try {
    return await run();
  } catch (error) {
    return errorJson(error);
  }
}

/** `?before=` as a page cursor, or null; a malformed value is a 400 rather than page one. */
export function cursorParam(request: Request, name = "before"): PageCursor | null {
  const parsed = parseCursor(new URL(request.url).searchParams.get(name));
  if (parsed === undefined) throw badRequest("Geçersiz sayfa imleci.");
  return parsed;
}

/** A bounded integer query parameter. */
export function intParam(request: Request, name: string, fallback: number, min: number, max: number): number {
  const raw = new URL(request.url).searchParams.get(name);
  const value = raw === null ? fallback : Number(raw);
  if (!Number.isInteger(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

/** Route params come as a promise in this Next version. */
export type Params<T extends string> = { params: Promise<Record<T, string>> };
