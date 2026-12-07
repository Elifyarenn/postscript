/**
 * Root: fonts, query cache, session, push-tap routing and the one stack every
 * inner screen is pushed onto. The splash stays up until fonts and the
 * keystore are read, so the reader never sees a blank white frame (A1).
 */
import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Stack, router } from "expo-router";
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
import { listenForPushTaps, syncPushRegistration } from "@/lib/push";
import { colors, fonts } from "@/theme";

void SplashScreen.preventAutoHideAsync();
void SystemUI.setBackgroundColorAsync(colors.paper);

// React Query follows the OS: refetch when the app comes back, pause offline
onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((state) => setOnline(state.isConnected !== false)),
);
AppState.addEventListener("change", (status) => {
  if (Platform.OS !== "web") focusManager.setFocused(status === "active");
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      // Retrying a 4xx never helps; network and 5xx get two more tries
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
            <AppStack fontsReady={fontsLoaded || fontError !== null} />
          </SessionProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function AppStack({ fontsReady }: { fontsReady: boolean }) {
  const { ready, signedIn } = useSession();
  const loaded = ready && fontsReady;

  useEffect(() => {
    if (loaded) void SplashScreen.hideAsync();
  }, [loaded]);

  useEffect(() => {
    if (!loaded) return;
    if (signedIn) void syncPushRegistration();
    // Coming back to the app retries a failed unregister and picks up a rotated token
    const foreground = AppState.addEventListener("change", (status) => {
      if (status === "active" && signedIn) void syncPushRegistration();
    });
    // A push only reaches a signed-in phone, but the session may have ended since
    const stopTaps = listenForPushTaps((route) => {
      if (signedIn) router.push(route as never);
      else router.push({ pathname: "/auth/login", params: { returnTo: route } });
    });
    return () => {
      foreground.remove();
      stopTaps();
    };
  }, [loaded, signedIn]);

  if (!loaded) return null;

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.night },
        headerTintColor: colors.onAccent,
        headerTitleStyle: { fontFamily: fonts.display, fontSize: 18 },
        headerBackButtonDisplayMode: "minimal",
        contentStyle: { backgroundColor: colors.paper },
        animation: "default",
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="reader/[number]" options={{ headerShown: false, animation: "fade" }} />
      <Stack.Screen name="compose" options={{ presentation: "modal", title: "Yeni gönderi" }} />
      <Stack.Screen name="report" options={{ presentation: "modal", title: "Bildir" }} />
      <Stack.Screen name="auth/bot-check" options={{ presentation: "modal", title: "Doğrulama" }} />
    </Stack>
  );
}
