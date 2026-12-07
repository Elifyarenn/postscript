/** Where a finished sign-in goes next: 2FA setup for staff, a handle, or the return route. */
import { router } from "expo-router";
import type { LoginResult } from "@/api/types";

export function finishSignIn(result: Extract<LoginResult, { status: "ok" }>, returnTo: string | null) {
  // Staff sign in as members until the second factor is set up (D-325)
  if (result.twoFactorSetupRequired) {
    router.replace({ pathname: "/settings/security", params: { required: "1" } });
    return;
  }
  if (!result.me.settings.username) {
    router.replace({ pathname: "/auth/username", params: returnTo ? { returnTo } : {} });
    return;
  }
  router.replace((returnTo ?? "/") as never);
}
