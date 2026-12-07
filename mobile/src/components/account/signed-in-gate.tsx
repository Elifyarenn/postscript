/**
 * Wraps a settings screen: signed out → a sign-in prompt with a safe return
 * route; signed in but `me` still loading → a spinner. The server checks the
 * session on every call anyway; this only avoids a screen full of 401s.
 */
import type { ReactNode } from "react";
import { router } from "expo-router";
import { useSession } from "@/lib/session";
import { safeReturnTo } from "@/lib/links";
import type { Me } from "@/api/types";
import { Empty, Loading } from "@/components/ui";

export function SignedInGate({ returnTo, children }: { returnTo?: string; children: (me: Me) => ReactNode }) {
  const { signedIn, me } = useSession();
  if (!signedIn) {
    const safe = safeReturnTo(returnTo ?? null);
    return (
      <Empty
        title="Oturum gerekli"
        body="Bu sayfayı görmek için giriş yapın."
        action={{
          label: "Giriş yap",
          onPress: () => router.push({ pathname: "/auth/login", params: safe ? { returnTo: safe } : {} }),
        }}
      />
    );
  }
  if (!me) return <Loading />;
  return <>{children(me)}</>;
}
