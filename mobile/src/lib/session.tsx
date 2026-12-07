/**
 * The signed-in state. The token is read from the keystore once at launch and
 * then held in memory for the API client; `me` is a query so every screen
 * shares one copy and the unread counters refresh with it.
 *
 * Sign-out (manual, a 401 from any call, a password change elsewhere) always
 * does the same four things: tell the server, forget the push token, wipe the
 * keystore and the private cache, and drop every cached query.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, configureClient } from "@/api/client";
import type { LoginResult, Me } from "@/api/types";
import { clearPrivateData, deleteToken, readToken, writeToken } from "./storage";
import { unregisterPushForSignOut } from "./push";

type SessionState = {
  /** False until the keystore has been read; screens show the splash meanwhile. */
  ready: boolean;
  signedIn: boolean;
  me: Me | null;
  /** Stores the token from a finished login (password or 2FA step). */
  completeSignIn: (result: Extract<LoginResult, { status: "ok" }>) => Promise<void>;
  signOut: (options?: { callServer?: boolean }) => Promise<void>;
  refreshMe: () => Promise<void>;
};

const SessionContext = createContext<SessionState | null>(null);

export const ME_KEY = ["me"] as const;

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const tokenRef = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const signingOut = useRef(false);

  const signOut = useCallback(
    async ({ callServer = true }: { callServer?: boolean } = {}) => {
      if (signingOut.current) return;
      signingOut.current = true;
      try {
        await unregisterPushForSignOut().catch(() => {});
        if (callServer && tokenRef.current) {
          await api("/auth/logout", { method: "POST" }).catch(() => {});
        }
        tokenRef.current = null;
        setToken(null);
        await deleteToken().catch(() => {});
        const cleanup = await clearPrivateData();
        // Store names only, never keys or contents
        if (!cleanup.ok) console.warn(`Sign-out cleanup incomplete: ${cleanup.failures.join(", ")}`);
        queryClient.clear();
      } finally {
        signingOut.current = false;
      }
    },
    [queryClient],
  );

  useEffect(() => {
    configureClient({
      getToken: () => tokenRef.current,
      // The server no longer knows this session: no point telling it again
      onUnauthorized: () => void signOut({ callServer: false }),
    });
  }, [signOut]);

  useEffect(() => {
    let cancelled = false;
    readToken().then((stored) => {
      if (cancelled) return;
      tokenRef.current = stored;
      setToken(stored);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const meQuery = useQuery({
    queryKey: ME_KEY,
    queryFn: async () => (await api<{ me: Me }>("/me")).me,
    enabled: ready && token !== null,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  const completeSignIn = useCallback(
    async (result: Extract<LoginResult, { status: "ok" }>) => {
      await writeToken(result.token);
      tokenRef.current = result.token;
      setToken(result.token);
      queryClient.setQueryData(ME_KEY, result.me);
    },
    [queryClient],
  );

  const refreshMe = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ME_KEY });
  }, [queryClient]);

  const value = useMemo<SessionState>(
    () => ({
      ready,
      signedIn: token !== null,
      me: token ? (meQuery.data ?? null) : null,
      completeSignIn,
      signOut,
      refreshMe,
    }),
    [ready, token, meQuery.data, completeSignIn, signOut, refreshMe],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const context = useContext(SessionContext);
  if (!context) throw new Error("useSession outside SessionProvider");
  return context;
}
