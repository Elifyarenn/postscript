/**
 * Root of PostScript Team: fonts, query cache, session, push-tap routing and
 * the gate. The gate follows the server's `team.me`: no session → sign-in,
 * staff without the second factor → its setup, nothing to open → an
 * explanation. Every screen still gets its own answer from the server.
 */
import { useEffect } from "react";
import { Alert, AppState, Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Stack, router, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import * as SystemUI from "expo-system-ui";
import { StatusBar } from "expo-status-bar";
import { focusManager, onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import NetInfo from "@react-native-community/netinfo";
import { useFonts, SourceSerif4_400Regular, SourceSerif4_400Regular_Italic, SourceSerif4_600SemiBold, SourceSerif4_700Bold } from "@expo-google-fonts/source-serif-4";
import { BodoniModa_600SemiBold, BodoniModa_700Bold } from "@expo-google-fonts/bodoni-moda";
import { CormorantGaramond_400Regular_Italic } from "@expo-google-fonts/cormorant-garamond";
import { isApiError } from "@/api/client";
import { SessionProvider, useSession } from "@/lib/session";
import { ScreenGate } from "@/components/screen-gate";
import { AppLockGate } from "@/components/app-lock";
import { enablePush, listenForPushTaps, markPushIntroShown, shouldOfferPushIntro, syncPushRegistration } from "@/lib/push";
import { colors, fonts } from "@/theme";

// A release build closes the app on any uncaught error, even one thrown by a
// button. Outside development the error is shown instead and the app stays
// open; render errors are caught earlier by the layouts' ErrorBoundary.
if (!__DEV__) {
  const fallback = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((error: unknown, isFatal?: boolean) => {
    try {
      Alert.alert("Beklenmeyen hata", error instanceof Error ? error.message : String(error));
    } catch {
      fallback(error, isFatal);
    }
  });
}

void SplashScreen.preventAutoHideAsync();
void SystemUI.setBackgroundColorAsync(colors.paper);

onlineManager.setEventListener((setOnline) => NetInfo.addEventListener((state) => setOnline(state.isConnected !== false)));
AppState.addEventListener("change", (status) => {
  if (Platform.OS !== "web") focusManager.setFocused(status === "active");
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      retry: (count, error) => count < 2 && (!isApiError(error) || error.retryable),
    },
    mutations: { retry: false },
  },
});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    SourceSerif4_400Regular,
    SourceSerif4_400Regular_Italic,
    SourceSerif4_600SemiBold,
    SourceSerif4_700Bold,
    BodoniModa_600SemiBold,
    BodoniModa_700Bold,
    CormorantGaramond_400Regular_Italic,
  });
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.paper }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <SessionProvider>
            <StatusBar style="light" />
            <AppLockGate>
              <AppStack fontsReady={fontsLoaded || fontError !== null} />
            </AppLockGate>
          </SessionProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function AppStack({ fontsReady }: { fontsReady: boolean }) {
  const { ready, signedIn, team } = useSession();
  const segments = useSegments();
  const area = segments[0] ?? "";

  useEffect(() => {
    if (ready && fontsReady) void SplashScreen.hideAsync();
  }, [ready, fontsReady]);

  // The gate: a route that is not for this state is replaced, never shown
  useEffect(() => {
    if (!ready) return;
    if (!signedIn) {
      if (area !== "auth") router.replace("/auth/login");
      return;
    }
    if (!team) return;
    if (team.twoFactorSetupRequired) {
      if (area !== "setup-2fa") router.replace("/setup-2fa");
    } else if (!team.hasTeamAccess) {
      if (area !== "no-access" && area !== "account") router.replace("/no-access");
    } else if (area === "auth" || area === "setup-2fa" || area === "no-access") {
      router.replace("/");
    }
  }, [ready, signedIn, team, area]);

  useEffect(() => {
    if (!ready || !signedIn) return;
    void syncPushRegistration();
    const foreground = AppState.addEventListener("change", (status) => {
      if (status === "active") void syncPushRegistration();
    });
    const stopTaps = listenForPushTaps((route) => router.push(route as never));
    return () => {
      foreground.remove();
      stopTaps();
    };
  }, [ready, signedIn]);

  // First sign-in on this phone: say what the notifications are for, then let
  // iOS/Android ask. Declining here leaves the switch in Hesap > Bildirimler (D-413).
  const teamOpen = Boolean(team?.hasTeamAccess && !team.twoFactorSetupRequired);
  useEffect(() => {
    if (!ready || !signedIn || !teamOpen) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void shouldOfferPushIntro().then((offer) => {
        if (cancelled || !offer) return;
        void markPushIntroShown();
        Alert.alert(
          "Bildirimlere izin verin",
          "Revizyon istekleri, editör kararları, görev atamaları, dönem başlangıçları ve duyurular size bildirim olarak gelsin. Bildirim türlerini Hesap > Bildirimler'den değiştirebilirsiniz.",
          [
            { text: "Şimdi değil", style: "cancel" },
            { text: "İzin ver", onPress: () => void enablePush() },
          ],
        );
      });
    }, 1200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ready, signedIn, teamOpen]);

  if (!ready || !fontsReady) return null;

  return (
    <Stack
      screenLayout={({ route, children }) => <ScreenGate routeName={route.name}>{children}</ScreenGate>}
      screenOptions={{
        headerStyle: { backgroundColor: colors.night },
        headerTintColor: colors.onAccent,
        headerTitleStyle: { fontFamily: fonts.display, fontSize: 18 },
        headerBackButtonDisplayMode: "minimal",
        contentStyle: { backgroundColor: colors.paper },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="auth/login" options={{ title: "PostScript Team", headerBackVisible: false }} />
      <Stack.Screen name="setup-2fa" options={{ title: "İki adımlı doğrulama", headerBackVisible: false }} />
      <Stack.Screen name="no-access" options={{ title: "PostScript Team", headerBackVisible: false }} />
    </Stack>
  );
}

export const unstable_settings = { initialRouteName: "(tabs)" };

// A screen that throws shows its error instead of closing the app
export { CrashScreen as ErrorBoundary } from "@/components/crash-screen";
