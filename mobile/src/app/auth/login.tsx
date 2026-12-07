/**
 * A2. E-mail and password. A wrong password and an unknown address get the
 * same message from the server; staff with a second factor continue to the
 * code screen, and the session is only stored after that step (A5).
 */
import { useCallback, useState } from "react";
import { View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { api, isApiError } from "@/api/client";
import type { LoginResult } from "@/api/types";
import { Body, Button, Notice, Page, TextField, Title } from "@/components/ui";
import { fieldError, formError, useSubmit } from "@/components/account/form";
import { setLoginChallenge } from "@/components/account/handoff";
import { finishSignIn } from "@/components/account/finish-sign-in";
import { useSession } from "@/lib/session";
import { safeReturnTo } from "@/lib/links";
import { space } from "@/theme";

export default function LoginScreen() {
  const params = useLocalSearchParams<{ returnTo?: string; email?: string; notice?: string }>();
  const returnTo = safeReturnTo(params.returnTo);
  const { completeSignIn } = useSession();
  const [email, setEmail] = useState(params.email ?? "");
  const [password, setPassword] = useState("");

  const run = useCallback(async () => {
    const result = await api<LoginResult>("/auth/login", {
      method: "POST",
      body: { email: email.trim(), password },
      anonymous: true,
    });
    if (result.status === "two_factor") {
      setLoginChallenge(result.challenge);
      setPassword("");
      router.push({ pathname: "/auth/two-factor", params: returnTo ? { returnTo } : {} });
      return;
    }
    await completeSignIn(result);
    finishSignIn(result, returnTo);
  }, [email, password, returnTo, completeSignIn]);

  const { submit, pending, error } = useSubmit(run);
  const unverified = isApiError(error) && error.code === "forbidden";
  const limited = isApiError(error) && error.code === "rate_limited";

  return (
    <>
      <Stack.Screen options={{ title: "Giriş yap" }} />
      <Page>
        <Title>Tekrar hoş geldiniz</Title>
        <Body muted>Dergiyi okumak için giriş gerekmez; topluluk, mesajlar ve kaydetme için gerekir.</Body>
        {params.notice ? <Notice tone="success">{params.notice}</Notice> : null}
        <TextField
          label="E-posta"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="next"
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
              <Button
                label="Doğrulama e-postasını yeniden gönder"
                variant="secondary"
                onPress={() => router.push({ pathname: "/auth/verify-pending", params: { email: email.trim() } })}
              />
            </View>
          </Notice>
        ) : error ? (
          <Notice tone={limited ? "warning" : "danger"} title={limited ? "Çok fazla deneme" : undefined}>
            {formError(error, ["email", "password"]) ?? ""}
          </Notice>
        ) : null}
        <Button label="Giriş yap" loading={pending} disabled={!email.trim() || !password} onPress={() => void submit()} />
        <Button label="Şifremi unuttum" variant="ghost" onPress={() => router.push({ pathname: "/auth/forgot", params: { email: email.trim() } })} />
        <Button
          label="Hesap oluştur"
          variant="secondary"
          onPress={() => router.push({ pathname: "/auth/register", params: returnTo ? { returnTo } : {} })}
        />
      </Page>
    </>
  );
}
