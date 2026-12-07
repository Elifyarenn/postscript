/**
 * The sign-in gate. A screen or an action that needs a member calls
 * `requireAuth(returnTo)`: signed in → true; otherwise the login screen opens
 * with an allow-listed return route, and the caller keeps its draft.
 */
import { useCallback } from "react";
import { router } from "expo-router";
import { useSession } from "@/lib/session";
import { safeReturnTo } from "@/lib/links";

export function useRequireAuth() {
  const { signedIn, me } = useSession();
  return useCallback(
    (returnTo?: string): boolean => {
      if (signedIn) {
        // A handle is needed for every community action (A6)
        if (me && !me.settings.username) {
          router.push({ pathname: "/auth/username", params: returnTo ? { returnTo } : {} });
          return false;
        }
        return true;
      }
      const safe = safeReturnTo(returnTo ?? null);
      router.push({ pathname: "/auth/login", params: safe ? { returnTo: safe } : {} });
      return false;
    },
    [signedIn, me],
  );
}
