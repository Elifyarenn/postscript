/**
 * Turnstile only runs on our own hostname, so the panel's /mobil/dogrulama
 * page renders it in a web view and posts the one-time token back (D-406).
 * The web view may load only our origin and Cloudflare's challenge frames.
 */
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { router, useLocalSearchParams } from "expo-router";
import { Body, Button, ErrorState, Loading } from "@/components/ui";
import { resolveBotCheck, type BotCheckResult } from "@/components/account/handoff";
import { SITE_ORIGIN } from "@/lib/config";
import { colors, space } from "@/theme";

const ALLOWED = [SITE_ORIGIN, "https://challenges.cloudflare.com", "about:blank"];

export default function BotCheckScreen() {
  const params = useLocalSearchParams<{ a?: string }>();
  const action = params.a === "resend" ? "resend" : "register";
  const answered = useRef(false);
  const [failed, setFailed] = useState(false);

  // Closing the modal without an answer must release the waiting form
  useEffect(
    () => () => {
      if (!answered.current) resolveBotCheck({ kind: "cancelled" });
    },
    [],
  );

  function finish(result: BotCheckResult) {
    if (answered.current) return;
    answered.current = true;
    resolveBotCheck(result);
    if (router.canGoBack()) router.back();
  }

  function onMessage(event: WebViewMessageEvent) {
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(event.nativeEvent.data) as Record<string, unknown>;
    } catch {
      return;
    }
    if (typeof data.token === "string" && data.token.length > 0 && data.token.length < 4096) finish({ kind: "token", token: data.token });
    else if (data.disabled === true) finish({ kind: "disabled" });
    else if (data.error) setFailed(true);
    // `expired` only means the widget refreshed itself; keep waiting
  }

  if (failed) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.paper }}>
        <ErrorState error={null} />
        <View style={{ padding: space.lg, gap: space.sm }}>
          <Body muted>Doğrulama yüklenemedi. Bağlantınızı kontrol edip yeniden deneyin.</Body>
          <Button label="Yeniden dene" onPress={() => setFailed(false)} />
          <Button label="Vazgeç" variant="ghost" onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  return (
    <WebView
      source={{ uri: `${SITE_ORIGIN}/mobil/dogrulama?a=${action}` }}
      originWhitelist={ALLOWED.map((origin) => `${origin}*`)}
      onShouldStartLoadWithRequest={(request) => ALLOWED.some((origin) => request.url.startsWith(origin))}
      onMessage={onMessage}
      onError={() => setFailed(true)}
      onHttpError={() => setFailed(true)}
      startInLoadingState
      renderLoading={() => <Loading label="Doğrulama yükleniyor" />}
      incognito
      javaScriptEnabled
      style={{ flex: 1, backgroundColor: colors.paper }}
    />
  );
}
