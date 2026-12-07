/**
 * A4. The new password from the e-mailed link. Every session ends on the
 * server, so a signed-in phone also forgets its token afterwards.
 */
import { useCallback, useState } from "react";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { ApiError, api, isApiError } from "@/api/client";
import { Body, Button, Notice, Page, TextField, Title } from "@/components/ui";
import { fieldError, formError, useSubmit } from "@/components/account/form";
import { PasswordChecklist, meetsPasswordRules } from "@/components/account/password-rules";
import { useSession } from "@/lib/session";

export default function ResetPasswordScreen() {
  const params = useLocalSearchParams<{ token?: string }>();
  const token = typeof params.token === "string" ? params.token : "";
  const { signedIn, signOut } = useSession();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  const run = useCallback(async () => {
    if (password !== confirm) throw new ApiError("bad_request", "Şifreler eşleşmiyor.", 400, { confirmPassword: ["Şifreler eşleşmiyor."] });
    await api("/auth/password-reset/confirm", { method: "POST", anonymous: true, body: { token, password } });
    if (signedIn) await signOut({ callServer: false });
    router.replace({ pathname: "/auth/login", params: { notice: "Şifreniz değişti. Yeni şifrenizle giriş yapın." } });
  }, [token, password, confirm, signedIn, signOut]);

  const { submit, pending, error } = useSubmit(run);
  const linkProblem = isApiError(error) && !error.fields && error.code !== "network" && error.code !== "timeout" && error.code !== "rate_limited";

  return (
    <>
      <Stack.Screen options={{ title: "Yeni şifre" }} />
      <Page>
        <Title level={2}>Yeni şifrenizi belirleyin</Title>
        <Body muted>Şifre değişince açık olan bütün oturumlar kapanır.</Body>
        {!token ? (
          <Notice tone="warning" title="Bağlantı eksik">Sıfırlama bağlantısı tam açılmadı; yeni bir bağlantı isteyin.</Notice>
        ) : (
          <>
            <TextField label="Yeni şifre" value={password} onChangeText={setPassword} secure autoComplete="new-password" textContentType="newPassword" error={fieldError(error, "password")} />
            <PasswordChecklist value={password} />
            <TextField label="Yeni şifre (tekrar)" value={confirm} onChangeText={setConfirm} secure autoComplete="new-password" textContentType="newPassword" error={fieldError(error, "confirmPassword")} />
            {error && !fieldError(error, "password") && !fieldError(error, "confirmPassword") ? (
              <Notice tone={linkProblem ? "warning" : "danger"} title={linkProblem ? "Bağlantı geçersiz" : undefined}>
                {formError(error) ?? ""}
              </Notice>
            ) : null}
            <Button label="Şifreyi kaydet" loading={pending} disabled={!meetsPasswordRules(password) || !confirm} onPress={() => void submit()} />
          </>
        )}
        {!token || linkProblem ? <Button label="Yeni bağlantı iste" variant="secondary" onPress={() => router.replace("/auth/forgot")} /> : null}
      </Page>
    </>
  );
}
