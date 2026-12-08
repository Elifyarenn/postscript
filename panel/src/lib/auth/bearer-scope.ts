/**
 * The PostScript Team API's bearer scope (D-409).
 *
 * A Team endpoint resolves the `Authorization: Bearer` session itself, then
 * runs the panel's own action code inside this scope. While the scope is
 * active, `getAuthContext` answers with that session instead of reading the
 * cookie, and the CSRF check stands down: a bearer header is never attached by
 * a browser on its own, so there is no cross-site form to guard against. The
 * scope is entered only by `runWithBearer`, which only the Team routes call
 * after resolving the token, so a cookie request can never reach it.
 */
import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import type { AuthContext } from "./session";

const scope = new AsyncLocalStorage<{ context: AuthContext }>();

export function runWithBearer<T>(context: AuthContext, run: () => Promise<T>): Promise<T> {
  return scope.run({ context }, run);
}

/** The bearer session of the running Team request, or null for everything else. */
export function bearerScope(): AuthContext | null {
  return scope.getStore()?.context ?? null;
}
