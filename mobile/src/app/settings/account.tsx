/**
 * F4. The e-mail address and the password. A new address is only used after
 * the link mailed to it is followed; a password change ends every other
 * session while this one stays.
 */
import { useCallback, useState } from "react";
import { Stack } from "expo-router";
import { ApiError, api } from "@/api/client";
import type { Me } from "@/api/types";
import { Body, Button, Card, Notice, Page, TextField, Title } from "@/components/ui";
import { fieldError, formError, useSubmit } from "@/components/account/form";
import { PasswordChecklist, meetsPasswordRules } from "@/components/account/password-rules";
import { SignedInGate } from "@/components/account/signed-in-gate";

export default function AccountSettingsScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "E-posta ve şifre" }} />
      <SignedInGate>
        {(me) => (
          <Page>
            <EmailForm me={me} />
            <PasswordForm />
          </Page>
        )}
      </SignedInGate>
    </>
  );
}

function EmailForm({ me }: { me: Me }) {
  const [newEmail, setNewEmail] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const run = useCallback(async () => {
    const result = await api<{ ok: true; message: string }>("/me/email", { method: "POST", body: { newEmail: newEmail.trim() } });
    setSent(result.message);
    setNewEmail("");
  }, [newEmail]);
  const { submit, pending, error } = useSubmit(run);

  return (
    <Card>
      <Title level={2}>E-posta</Title>
      <Body>{`Şu anki adres: ${me.email}`}</Body>
      {!me.emailVerified ? <Notice tone="warning">Bu adres henüz doğrulanmadı.</Notice> : null}
      <Body muted>
        Yeni adrese bir onay bağlantısı gönderilir. Bağlantıyı açana kadar mevcut adresiniz geçerli kalır; onayladığınızda tüm oturumlarınız kapanır.
      </Body>
      <TextField
        label="Yeni e-posta"
        value={newEmail}
        onChangeText={setNewEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
        error={fieldError(error, "newEmail")}
      />
      {sent ? <Notice tone="success">{sent}</Notice> : null}
      {error && !fieldError(error, "newEmail") ? <Notice tone="danger">{formError(error) ?? ""}</Notice> : null}
      <Button label="Onay bağlantısı gönder" loading={pending} disabled={!newEmail.trim()} onPress={() => void submit()} />
    </Card>
  );
}

function PasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState(false);
  const run = useCallback(async () => {
    setDone(false);
    if (next !== confirm) throw new ApiError("bad_request", "Yeni şifreler eşleşmiyor.", 400, { confirmPassword: ["Yeni şifreler eşleşmiyor."] });
    await api("/me/password", { method: "POST", body: { currentPassword: current, newPassword: next, confirmPassword: confirm } });
    setCurrent("");
    setNext("");
    setConfirm("");
    setDone(true);
  }, [current, next, confirm]);
  const { submit, pending, error } = useSubmit(run);
  const fields = ["currentPassword", "newPassword", "password", "confirmPassword"];

  return (
    <Card>
      <Title level={2}>Şifre</Title>
      <Body muted>Şifreniz değişince diğer cihazlardaki oturumlar kapanır; bu telefon açık kalır.</Body>
      <TextField label="Mevcut şifre" value={current} onChangeText={setCurrent} secure autoComplete="current-password" textContentType="password" error={fieldError(error, "currentPassword")} />
      <TextField
        label="Yeni şifre"
        value={next}
        onChangeText={setNext}
        secure
        autoComplete="new-password"
        textContentType="newPassword"
        error={fieldError(error, "newPassword") ?? fieldError(error, "password")}
      />
      <PasswordChecklist value={next} />
      <TextField label="Yeni şifre (tekrar)" value={confirm} onChangeText={setConfirm} secure autoComplete="new-password" textContentType="newPassword" error={fieldError(error, "confirmPassword")} />
      {done ? <Notice tone="success">Şifreniz değişti. Diğer oturumlar kapatıldı.</Notice> : null}
      {formError(error, fields) ? <Notice tone="danger">{formError(error, fields) ?? ""}</Notice> : null}
      <Button label="Şifreyi değiştir" loading={pending} disabled={!current || !meetsPasswordRules(next) || !confirm} onPress={() => void submit()} />
    </Card>
  );
}
