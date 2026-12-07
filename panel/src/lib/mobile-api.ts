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
import { z } from "zod";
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
import type { RequestMeta } from "@/services/auth";

export const MOBILE_API_VERSION = 1;

/** The raw bearer token, or null. Never logged. */
export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer ([A-Za-z0-9_-]{16,200})$/.exec(header.trim());
  return match ? match[1]! : null;
}

/** The caller, or null; invalid tokens read as anonymous. */
export async function optionalMobileAuth(request: Request): Promise<AuthContext | null> {
  const token = bearerToken(request);
  if (!token) return null;
  const context = await resolveSessionToken(token);
  return context ? withoutUnprovenStaffRights(context) : null;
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

/** The JSON body, or 400. Bodies are small: anything above 64 KiB is refused. */
export async function readJson(request: Request): Promise<unknown> {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > 65_536) throw badRequest("İstek gövdesi çok büyük.");
  try {
    return await request.json();
  } catch {
    throw badRequest("Geçersiz JSON gövdesi.");
  }
}

/** A private answer: never cached by anyone. */
export function privateJson(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: { "cache-control": "private, no-store" } });
}

/** Runs a handler and turns every thrown `AppError` into the shared error body. */
export async function handle(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    return errorJson(error);
  }
}

/** `?before=` as a date, or null; a malformed value is a 400 rather than page one. */
export function cursorParam(request: Request, name = "before"): Date | null {
  const raw = new URL(request.url).searchParams.get(name);
  if (!raw) return null;
  const parsed = z.iso.datetime({ offset: true }).safeParse(raw);
  if (!parsed.success) throw badRequest("Geçersiz sayfa imleci.");
  return new Date(parsed.data);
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
