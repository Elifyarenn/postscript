/** A4. Asks for a reset link; the same neutral answer for every address. */
import { useCallback, useState } from "react";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { api, isApiError } from "@/api/client";
import { Body, Button, Notice, Page, TextField, Title } from "@/components/ui";
import { fieldError, formError, useSubmit } from "@/components/account/form";

export default function ForgotPasswordScreen() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? "");
  const [done, setDone] = useState<string | null>(null);

  const run = useCallback(async () => {
    const result = await api<{ ok: true; message: string }>("/auth/password-reset", {
      method: "POST",
      anonymous: true,
      body: { email: email.trim() },
    });
    setDone(result.message);
  }, [email]);

  const { submit, pending, error } = useSubmit(run);

  return (
    <>
      <Stack.Screen options={{ title: "Şifre sıfırlama" }} />
      <Page>
        <Title level={2}>Şifrenizi mi unuttunuz?</Title>
        <Body muted>E-posta adresinizi girin; kayıtlıysa 30 dakika geçerli bir sıfırlama bağlantısı göndereceğiz.</Body>
        {done ? (
          <>
            <Notice tone="success">{done}</Notice>
            <Button label="Giriş ekranına dön" onPress={() => router.replace({ pathname: "/auth/login", params: { email: email.trim() } })} />
          </>
        ) : (
          <>
            <TextField
              label="E-posta"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              onSubmitEditing={() => void submit()}
              error={fieldError(error, "email")}
            />
            {error && !fieldError(error, "email") ? (
              <Notice tone={isApiError(error) && error.code === "rate_limited" ? "warning" : "danger"}>{formError(error) ?? ""}</Notice>
            ) : null}
            <Button label="Bağlantı gönder" loading={pending} disabled={!email.trim()} onPress={() => void submit()} />
          </>
        )}
      </Page>
    </>
  );
}
