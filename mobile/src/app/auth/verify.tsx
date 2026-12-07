/**
 * A3. The e-mailed link opened in the app. The link alone is not enough: the
 * password chosen at registration is asked for (D-325), and no session is
 * opened here, the member signs in afterwards.
 */
import { useCallback, useState } from "react";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { api, isApiError } from "@/api/client";
import { Body, Button, Notice, Page, TextField, Title } from "@/components/ui";
import { fieldError, formError, useSubmit } from "@/components/account/form";

export default function VerifyEmailScreen() {
  const params = useLocalSearchParams<{ token?: string }>();
  const token = typeof params.token === "string" ? params.token : "";
  const [password, setPassword] = useState("");

  const run = useCallback(async () => {
    await api("/auth/verify-email", { method: "POST", anonymous: true, body: { token, password } });
    router.replace({ pathname: "/auth/login", params: { notice: "E-posta adresiniz doğrulandı. Şimdi giriş yapabilirsiniz." } });
  }, [token, password]);

  const { submit, pending, error } = useSubmit(run);
  const linkProblem = isApiError(error) && (error.code === "not_found" || error.code === "gone" || (error.code === "bad_request" && !error.fields));

  if (!token) {
    return (
      <Page>
        <Stack.Screen options={{ title: "E-posta doğrulama" }} />
        <Notice tone="warning" title="Bağlantı eksik">
          Doğrulama bağlantısı tam açılmadı. E-postadaki bağlantıya yeniden dokunun ya da yeni bir bağlantı isteyin.
        </Notice>
        <Button label="Yeni bağlantı iste" onPress={() => router.replace("/auth/verify-pending")} />
      </Page>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: "E-posta doğrulama" }} />
      <Page>
        <Title level={2}>Hesabınızı etkinleştirin</Title>
        <Body muted>Bu bağlantıyı siz istediyseniz kayıtta seçtiğiniz şifreyi girin.</Body>
        <TextField
          label="Şifre"
          value={password}
          onChangeText={setPassword}
          secure
          autoComplete="current-password"
          textContentType="password"
          onSubmitEditing={() => void submit()}
          error={fieldError(error, "password")}
        />
        {linkProblem ? (
          <Notice tone="warning" title="Bağlantı geçersiz">
            {formError(error) ?? "Bağlantının süresi dolmuş ya da daha önce kullanılmış olabilir."}
          </Notice>
        ) : error && !fieldError(error, "password") ? (
          <Notice tone="danger">{formError(error) ?? ""}</Notice>
        ) : null}
        <Button label="Doğrula" loading={pending} disabled={!password} onPress={() => void submit()} />
        {linkProblem ? <Button label="Yeni bağlantı iste" variant="secondary" onPress={() => router.replace("/auth/verify-pending")} /> : null}
      </Page>
    </>
  );
}
