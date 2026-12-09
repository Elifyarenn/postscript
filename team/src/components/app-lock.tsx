/**
 * The lock screen over the whole app (D-413). While the app is in the app
 * switcher the same cover hides what was on screen. Only shown to a signed-in
 * account with the lock switched on.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { Lock } from "lucide-react-native";
import { Body, Button } from "@/components/ui";
import { isLockEnabled, needsRelock, unlock } from "@/lib/app-lock";
import { useSession } from "@/lib/session";
import { colors, space } from "@/theme";

export function AppLockGate({ children }: { children: ReactNode }) {
  const { signedIn } = useSession();
  const [locked, setLocked] = useState(false);
  const [covered, setCovered] = useState(false);
  const backgroundedAt = useRef<number | null>(null);
  const checking = useRef(false);

  const ask = useCallback(async () => {
    if (checking.current) return;
    checking.current = true;
    try {
      if (await unlock()) setLocked(false);
    } finally {
      checking.current = false;
    }
  }, []);

  // Cold start: locked from the first frame when the switch is on
  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    void isLockEnabled().then((enabled) => {
      if (cancelled || !enabled) return;
      setLocked(true);
      void ask();
    });
    return () => {
      cancelled = true;
    };
  }, [signedIn, ask]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (status) => {
      if (!signedIn) return;
      if (status === "active") {
        setCovered(false);
        const away = backgroundedAt.current;
        backgroundedAt.current = null;
        void isLockEnabled().then((enabled) => {
          if (enabled && needsRelock(away, Date.now())) {
            setLocked(true);
            void ask();
          }
        });
      } else {
        if (status === "background" && backgroundedAt.current === null) backgroundedAt.current = Date.now();
        void isLockEnabled().then((enabled) => setCovered(enabled));
      }
    });
    return () => subscription.remove();
  }, [signedIn, ask]);

  return (
    <View style={{ flex: 1 }}>
      {children}
      {/* Signed out, nothing is behind the cover to protect */}
      {signedIn && (locked || covered) ? (
        <View style={[StyleSheet.absoluteFill, styles.cover]} accessibilityViewIsModal>
          <Image source={require("../../assets/wordmark-light.png")} style={{ width: 200, height: 26 }} contentFit="contain" accessibilityLabel="PostScript Team" />
          {locked ? (
            <>
              <Lock color={colors.onAccent} size={28} />
              <Body style={{ color: colors.onAccent, textAlign: "center" }}>Uygulama kilitli.</Body>
              <Button label="Kilidi aç" onPress={() => void ask()} />
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { backgroundColor: colors.night, alignItems: "center", justifyContent: "center", gap: space.lg, padding: space.xl },
});
