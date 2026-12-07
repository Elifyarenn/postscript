/**
 * A4. Confirms a new e-mail address from the link sent to it. Every session
 * ends on the server (D-165), so the phone signs out and the member signs in
 * with the new address. A tap is asked for so the change is never a surprise.
 */
import { useCallback } from "react";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { api } from "@/api/client";
import { Body, Button, Notice, Page, Title } from "@/components/ui";
import { formError, useSubmit } from "@/components/account/form";
import { useSession } from "@/lib/session";

export default function EmailChangeScreen() {
  const params = useLocalSearchParams<{ token?: string }>();
  const token = typeof params.token === "string" ? params.token : "";
  const { signedIn, signOut } = useSession();

  const run = useCallback(async () => {
    await api("/auth/email-change/confirm", { method: "POST", anonymous: true, body: { token } });
    if (signedIn) await signOut({ callServer: false });
    router.replace({ pathname: "/auth/login", params: { notice: "Yeni e-posta adresiniz onaylandı. Bu adresle giriş yapın." } });
  }, [token, signedIn, signOut]);

  const { submit, pending, error } = useSubmit(run);

  return (
    <>
      <Stack.Screen options={{ title: "E-posta değişikliği" }} />
      <Page>
        <Title level={2}>Yeni adresi onaylayın</Title>
        <Body>Onayladığınızda hesabınızın e-posta adresi değişir ve tüm cihazlardaki oturumlarınız kapanır.</Body>
        {!token ? <Notice tone="warning" title="Bağlantı eksik">Onay bağlantısı tam açılmadı. E-postadaki bağlantıya yeniden dokunun.</Notice> : null}
        {error ? <Notice tone="danger">{formError(error) ?? ""}</Notice> : null}
        <Button label="Adresi onayla" loading={pending} disabled={!token} onPress={() => void submit()} />
        <Button label="Vazgeç" variant="ghost" onPress={() => router.replace("/")} />
      </Page>
    </>
  );
}
