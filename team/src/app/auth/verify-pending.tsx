/**
 * A3. "Check your inbox". Resending goes through the same limit and bot check
 * as the web form; the answer is the same whether the address is known or not.
 */
import { useCallback, useState } from "react";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { ApiError, api, isApiError } from "@/api/client";
import { Body, Button, Notice, Page, TextField, Title } from "@/components/ui";
import { formError, useSubmit } from "@/components/account/form";
import { botTokenOf, requestBotToken } from "@/components/account/handoff";

export default function VerifyPendingScreen() {
  const params = useLocalSearchParams<{ email?: string; returnTo?: string }>();
  const [email, setEmail] = useState(params.email ?? "");
  const [sent, setSent] = useState(false);

  const run = useCallback(async () => {
    const check = await requestBotToken("resend");
    const botToken = botTokenOf(check);
    if (botToken === undefined) {
      if (check.kind === "error") throw new ApiError("bad_request", check.message, 400);
      return;
    }
    await api("/auth/resend-verification", { method: "POST", anonymous: true, body: { email: email.trim(), botToken } });
    setSent(true);
  }, [email]);

  const { submit, pending, error } = useSubmit(run);
  const limited = isApiError(error) && error.code === "rate_limited";

  return (
    <>
      <Stack.Screen options={{ title: "E-posta doğrulama" }} />
      <Page>
        <Title level={2}>E-postanızı kontrol edin</Title>
        <Body>
          {params.email
            ? `${params.email} adresine bir doğrulama bağlantısı gönderdik.`
            : "Kayıt sırasında verdiğiniz adrese bir doğrulama bağlantısı gönderdik."}{" "}
          Bağlantıyı bu telefonda açarsanız uygulama doğrulamayı tamamlar. Bağlantı 24 saat geçerlidir.
        </Body>
        <Body muted>Hesabınız bağlantıya tıklayıp kayıtta seçtiğiniz şifreyi girdiğinizde oluşur.</Body>
        {sent ? <Notice tone="success">Adres kayıtlıysa yeni bir doğrulama bağlantısı gönderildi.</Notice> : null}
        {error ? <Notice tone={limited ? "warning" : "danger"}>{formError(error) ?? ""}</Notice> : null}
        <TextField
          label="E-posta"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
        />
        <Button label="Bağlantıyı yeniden gönder" variant="secondary" loading={pending} disabled={!email.trim()} onPress={() => void submit()} />
        <Button
          label="Giriş ekranına dön"
          variant="ghost"
          onPress={() => router.replace({ pathname: "/auth/login", params: { email: email.trim(), ...(params.returnTo ? { returnTo: params.returnTo } : {}) } })}
        />
      </Page>
    </>
  );
}
