/**
 * Sign-in for PostScript Team: the same accounts and rules as the panel. Staff
 * with a second factor continue to the code screen; the session is stored only
 * after that step. This app keeps its own session, apart from the reader app.
 */
import { useCallback, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { api, isApiError } from "@/api/client";
import type { LoginResult } from "@/api/types";
import { Body, Button, Notice, Page, TextField, Title } from "@/components/ui";
import { fieldError, formError, useSubmit } from "@/components/account/form";
import { setLoginChallenge } from "@/components/account/handoff";
import { useSession } from "@/lib/session";
import { openInApp } from "@/lib/browser";
import { SITE_ORIGIN } from "@/lib/config";
import { space } from "@/theme";

export default function LoginScreen() {
  const params = useLocalSearchParams<{ email?: string; notice?: string }>();
  const { completeSignIn } = useSession();
  const [email, setEmail] = useState(params.email ?? "");
  const [password, setPassword] = useState("");

  const run = useCallback(async () => {
    const result = await api<LoginResult>("/auth/login", { method: "POST", body: { email: email.trim(), password }, anonymous: true });
    if (result.status === "two_factor") {
      setLoginChallenge(result.challenge);
      setPassword("");
      router.push("/auth/two-factor");
      return;
    }
    // The gate in the root layout decides where a fresh session goes
    await completeSignIn(result);
  }, [email, password, completeSignIn]);

  const { submit, pending, error } = useSubmit(run);
  const unverified = isApiError(error) && error.code === "forbidden";
  const limited = isApiError(error) && error.code === "rate_limited";

  return (
    <Page>
      <Title>Ekip girişi</Title>
      <Body muted>Yazarlar, tasarımcılar, editörler ve yöneticiler panel hesaplarıyla giriş yapar.</Body>
      {params.notice ? <Notice tone="success">{params.notice}</Notice> : null}
      <TextField
        label="E-posta"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        error={fieldError(error, "email")}
      />
      <TextField
        label="Şifre"
        value={password}
        onChangeText={setPassword}
        secure
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
        error={fieldError(error, "password")}
      />
      {unverified ? (
        <Notice tone="warning" title="E-posta doğrulanmadı">
          <View style={{ gap: space.sm }}>
            <Body>{formError(error)}</Body>
            <Button label="Doğrulama e-postasını yeniden gönder" variant="secondary" onPress={() => router.push({ pathname: "/auth/verify-pending", params: { email: email.trim() } })} />
          </View>
        </Notice>
      ) : error ? (
        <Notice tone={limited ? "warning" : "danger"} title={limited ? "Çok fazla deneme" : undefined}>
          {formError(error, ["email", "password"]) ?? ""}
        </Notice>
      ) : null}
      <Button label="Giriş yap" loading={pending} disabled={!email.trim() || !password} onPress={() => void submit()} />
      <Button label="Şifremi unuttum" variant="ghost" onPress={() => router.push({ pathname: "/auth/forgot", params: { email: email.trim() } })} />
      {/* The privacy policy is reachable before signing in too (App Review 5.1.1) */}
      <Button label="Gizlilik ve KVKK aydınlatma metni" variant="ghost" onPress={() => void openInApp(`${SITE_ORIGIN}/kvkk`)} />
    </Page>
  );
}
