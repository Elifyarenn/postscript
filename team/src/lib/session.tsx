/**
 * The signed-in state of PostScript Team. The token lives in this app's own
 * keystore entry (`pst.session`), apart from the reader app's (D-409): signing
 * in or out here never touches the other app's session.
 *
 * `team` is the server's answer to "what may this account open"; every screen
 * and menu is drawn from it and refreshed with it.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, configureClient } from "@/api/client";
import type { LoginResult, TeamMe } from "@/api/types";
import { clearPrivateData, deleteToken, readToken, writeToken } from "./storage";
import { unregisterPushForSignOut } from "./push";

type SessionState = {
  ready: boolean;
  signedIn: boolean;
  team: TeamMe | null;
  teamError: unknown;
  completeSignIn: (result: Extract<LoginResult, { status: "ok" }>) => Promise<void>;
  signOut: (options?: { callServer?: boolean }) => Promise<void>;
  refreshTeam: () => Promise<void>;
};

const SessionContext = createContext<SessionState | null>(null);

export const TEAM_KEY = ["view", "team.me", {}] as const;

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
        if (callServer && tokenRef.current) await api("/auth/logout", { method: "POST" }).catch(() => {});
        tokenRef.current = null;
        setToken(null);
        await deleteToken().catch(() => {});
        const cleanup = await clearPrivateData();
        if (!cleanup.ok) console.warn(`Sign-out cleanup incomplete: ${cleanup.failures.join(", ")}`);
        queryClient.clear();
      } finally {
        signingOut.current = false;
      }
    },
    [queryClient],
  );

  useEffect(() => {
    configureClient({ getToken: () => tokenRef.current, onUnauthorized: () => void signOut({ callServer: false }) });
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

  const teamQuery = useQuery({
    queryKey: TEAM_KEY,
    queryFn: () => api<TeamMe>("/team/views/team.me"),
    enabled: ready && token !== null,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  const completeSignIn = useCallback(
    async (result: Extract<LoginResult, { status: "ok" }>) => {
      await writeToken(result.token);
      tokenRef.current = result.token;
      setToken(result.token);
      await queryClient.invalidateQueries({ queryKey: TEAM_KEY });
    },
    [queryClient],
  );

  const refreshTeam = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: TEAM_KEY });
  }, [queryClient]);

  const value = useMemo<SessionState>(
    () => ({
      ready,
      signedIn: token !== null,
      team: token ? (teamQuery.data ?? null) : null,
      teamError: teamQuery.error,
      completeSignIn,
      signOut,
      refreshTeam,
    }),
    [ready, token, teamQuery.data, teamQuery.error, completeSignIn, signOut, refreshTeam],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const context = useContext(SessionContext);
  if (!context) throw new Error("useSession outside SessionProvider");
  return context;
}

/** The signed-in Team caller; screens under the gate may rely on it. */
export function useTeam(): TeamMe {
  const { team } = useSession();
  if (!team) throw new Error("useTeam before team.me loaded");
  return team;
}
