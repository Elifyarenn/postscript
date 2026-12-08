/**
 * Wraps every screen of the root stack (its `screenLayout`). Two jobs:
 *
 * - A screen past sign-in renders only once `team.me` is here. On a cold start
 *   the stack mounts its first route before the server has answered, and after
 *   a sign-out the old route renders once more before the gate moves away;
 *   without this wait, `useTeam` throws on those renders.
 * - Each screen gets its own error boundary, so a screen that throws shows
 *   its error while the stack and the tabs keep working.
 */
import { Component, type ReactElement, type ReactNode } from "react";
import { View } from "react-native";
import { Button, ErrorState, Loading } from "@/components/ui";
import { CrashScreen } from "@/components/crash-screen";
import { useSession } from "@/lib/session";
import { colors, gutter, space } from "@/theme";

export function ScreenGate({ routeName, children }: { routeName: string; children: ReactElement }) {
  return (
    <ScreenBoundary>
      {routeName.startsWith("auth/") ? children : <TeamWait>{children}</TeamWait>}
    </ScreenBoundary>
  );
}

function TeamWait({ children }: { children: ReactElement }) {
  const { signedIn, team, teamError, refreshTeam, signOut } = useSession();
  if (team) return children;
  // Signed out: the gate is already replacing this route with sign-in
  if (!signedIn || !teamError) return <Loading />;
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper, padding: gutter, gap: space.md }}>
      <ErrorState error={teamError} onRetry={() => void refreshTeam()} />
      <Button label="Çıkış yap" variant="ghost" onPress={() => void signOut()} />
    </View>
  );
}

class ScreenBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  render() {
    if (this.state.error) {
      return <CrashScreen error={this.state.error} retry={async () => this.setState({ error: null })} />;
    }
    return this.props.children;
  }
}
