/**
 * The site's own reader or game inside the app (D-412). Private and
 * cache-less (`incognito`): nothing is kept on the phone for offline reading,
 * and a link out of the reader opens the matching app screen or nothing at
 * all, never an outside browser.
 */
import { useState } from "react";
import { ActivityIndicator, StatusBar, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Stack, router } from "expo-router";
import { WebView } from "react-native-webview";
import { X } from "lucide-react-native";
import { Body, Button, IconButton } from "@/components/ui";
import { SITE_ORIGIN } from "@/lib/config";
import { appRouteFor } from "@/lib/links";
import { mayLoadInWebView } from "@/lib/web-issues";
import { colors, space } from "@/theme";

export function InAppWeb({ path, issue, title }: { path: string; issue: number; title: string }) {
  const insets = useSafeAreaInsets();
  const [failed, setFailed] = useState(false);
  const [key, setKey] = useState(0);

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <Stack.Screen options={{ headerShown: false, title }} />
      <StatusBar barStyle="light-content" />
      {failed ? (
        <View style={styles.center}>
          <Body style={{ color: colors.paper, textAlign: "center" }}>Sayfa açılamadı. Bağlantınızı kontrol edip yeniden deneyin.</Body>
          <Button
            label="Yeniden dene"
            variant="secondary"
            onPress={() => {
              setFailed(false);
              setKey((value) => value + 1);
            }}
          />
        </View>
      ) : (
        <WebView
          key={key}
          source={{ uri: `${SITE_ORIGIN}${path}` }}
          style={{ flex: 1, backgroundColor: colors.night }}
          incognito
          cacheEnabled={false}
          cacheMode="LOAD_NO_CACHE"
          setSupportMultipleWindows={false}
          allowFileAccess={false}
          allowsLinkPreview={false}
          allowsBackForwardNavigationGestures={false}
          mediaPlaybackRequiresUserAction
          startInLoadingState
          renderLoading={() => (
            <View style={[StyleSheet.absoluteFill, styles.center]}>
              <ActivityIndicator color={colors.paper} />
            </View>
          )}
          onShouldStartLoadWithRequest={(request) => {
            if (mayLoadInWebView(request.url, SITE_ORIGIN, issue)) return true;
            // A link to an article, profile or another issue opens the app's own screen
            if (request.isTopFrame !== false && request.url.startsWith(`${SITE_ORIGIN}/`)) {
              const route = appRouteFor(request.url.slice(SITE_ORIGIN.length));
              if (route) router.push(route as never);
            }
            return false;
          }}
          onFileDownload={() => {}}
          onError={() => setFailed(true)}
          onHttpError={(event) => {
            if (event.nativeEvent.statusCode >= 500) setFailed(true);
          }}
        />
      )}
      <View style={[styles.close, { top: insets.top + space.xs }]}>
        <IconButton label="Kapat" icon={<X color={colors.paper} size={22} />} onPress={() => (router.canGoBack() ? router.back() : router.replace("/dergi"))} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.night },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.md, padding: space.xl },
  close: { position: "absolute", right: space.sm, backgroundColor: "rgba(0,0,0,0.35)", borderRadius: 22 },
});
