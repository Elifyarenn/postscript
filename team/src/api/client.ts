/**
 * The one HTTP client for /api/mobile/v1, used by PostScript Team (D-406, D-409).
 *
 * - The session token comes from the keystore (see `session.ts`) and travels
 *   only in the Authorization header: never in a URL, a log or analytics.
 * - Every failure becomes an `ApiError` with the server's code and message,
 *   or a `network` / `timeout` code when the server was never reached, so the
 *   screens can tell offline, rate limit, 401/403 and 404/410 apart.
 * - A 401 on an authenticated call means the session ended elsewhere (revoked,
 *   idle, password changed): the registered handler signs the app out.
 */
import { Platform } from "react-native";
import { API_BASE, APP_VERSION } from "@/lib/config";
import type { ApiErrorBody } from "./types";

export type ApiErrorCode =
  | "bad_request"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "gone"
  | "conflict"
  | "rate_limited"
  | "two_factor_required"
  | "announcement_required"
  | "internal"
  | "network"
  | "timeout";

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly fields?: Record<string, string[]>;

  constructor(code: ApiErrorCode, message: string, status: number, fields?: Record<string, string[]>) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.fields = fields;
  }

  /** True when retrying the same request later may succeed. */
  get retryable(): boolean {
    return this.code === "network" || this.code === "timeout" || this.code === "internal" || this.code === "rate_limited";
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** A user-facing sentence for any thrown value; never a stack or a raw body. */
export function errorMessage(error: unknown): string {
  if (isApiError(error)) {
    if (error.code === "network") return "Bağlantı kurulamadı. İnternet bağlantınızı kontrol edin.";
    if (error.code === "timeout") return "Sunucu zamanında yanıt vermedi. Tekrar deneyin.";
    return error.message;
  }
  return "Beklenmeyen bir hata oluştu.";
}

let tokenProvider: () => string | null = () => null;
let onUnauthorized: () => void = () => {};

/** Wired by the session provider; kept here so the client has no React dependency. */
export function configureClient(options: { getToken: () => string | null; onUnauthorized: () => void }): void {
  tokenProvider = options.getToken;
  onUnauthorized = options.onUnauthorized;
}

const USER_AGENT = `PostScript-Team/${APP_VERSION} (${Platform.OS})`;
const TIMEOUT_MS = 20_000;

export type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** Multipart uploads pass a FormData instead of a JSON body. */
  form?: FormData;
  query?: Record<string, string | number | null | undefined>;
  signal?: AbortSignal;
  /** Skip the token even when signed in (auth endpoints). */
  anonymous?: boolean;
};

function buildUrl(path: string, query?: RequestOptions["query"]): string {
  const url = `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
  if (!query) return url;
  const parts = Object.entries(query)
    .filter(([, value]) => value !== null && value !== undefined && value !== "")
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  return parts.length ? `${url}?${parts.join("&")}` : url;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const token = options.anonymous ? null : tokenProvider();
  const headers: Record<string, string> = { accept: "application/json", "user-agent": USER_AGENT };
  if (token) headers.authorization = `Bearer ${token}`;
  let body: string | FormData | undefined;
  if (options.form) {
    body = options.form;
  } else if (options.body !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.form ? TIMEOUT_MS * 3 : TIMEOUT_MS);
  options.signal?.addEventListener("abort", () => controller.abort());

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method: options.method ?? "GET",
      headers,
      body,
      signal: controller.signal,
    });
  } catch {
    if (options.signal?.aborted) throw new ApiError("network", "İstek iptal edildi.", 0);
    throw controller.signal.aborted
      ? new ApiError("timeout", "Sunucu zamanında yanıt vermedi.", 0)
      : new ApiError("network", "Bağlantı kurulamadı.", 0);
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 204) return undefined as T;
  let parsed: unknown = null;
  try {
    parsed = await response.json();
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const envelope = parsed as Partial<ApiErrorBody> | null;
    const code = (envelope?.error?.code ?? (response.status >= 500 ? "internal" : "bad_request")) as ApiErrorCode;
    const message = envelope?.error?.message ?? "Beklenmeyen bir hata oluştu.";
    if (response.status === 401 && token) onUnauthorized();
    throw new ApiError(code, message, response.status, envelope?.error?.fields);
  }
  return parsed as T;
}

/** The session header for a download the fetch above does not make (private files). */
export function bearerHeaders(): Record<string, string> {
  const token = tokenProvider();
  return token ? { authorization: `Bearer ${token}`, "user-agent": USER_AGENT } : { "user-agent": USER_AGENT };
}

/** Turns a panel-relative picture path into something `expo-image` can load. */
export function imageSource(path: string | null | undefined): { uri: string; headers?: Record<string, string> } | null {
  if (!path) return null;
  if (/^https:\/\//.test(path)) return { uri: path };
  // A downloaded issue's picture (offline-store.ts) is already on this phone
  if (path.startsWith("file://")) return { uri: path };
  // Profile pictures sit behind a session: the mobile route serves them to a bearer token
  const media = /^\/api\/media\/([0-9a-f-]{36})$/.exec(path);
  if (media) {
    const token = tokenProvider();
    return { uri: `${API_BASE}/media/${media[1]}`, headers: token ? { authorization: `Bearer ${token}` } : undefined };
  }
  if (path.startsWith("/")) return { uri: `${API_BASE.replace(/\/api\/mobile\/v1$/, "")}${path}` };
  return null;
}
