/**
 * Password, e-mail and the second factor. A password change ends the other
 * sessions; turning the second factor off or on ends all of them, this one too.
 */
import { useState } from "react";
import { Text } from "react-native";
import * as Clipboard from "expo-clipboard";
import { Stack, router } from "expo-router";
import { Body, Button, Card, Notice } from "@/components/ui";
import { ActionForm, Expander, ViewScreen } from "@/components/kit";
import { useView } from "@/lib/team";
import { useSession } from "@/lib/session";
import { space, type } from "@/theme";

type Account = { profile: { email: string; pendingEmail: string | null; role: string }; twoFactor: { enabled: boolean; recoveryCodesLeft: number } };

export default function Security() {
  const query = useView<Account>("account");
  const { signOut } = useSession();
  const [codes, setCodes] = useState<string[] | null>(null);
  const staff = (role: string) => role === "editor" || role === "admin";
  return (
    <>
      <Stack.Screen options={{ title: "Güvenlik" }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            <Expander title="Şifre değiştir">
              <ActionForm
                action="account.changePassword"
                fields={[
                  { name: "currentPassword", label: "Mevcut şifre", kind: "password", required: true },
                  { name: "password", label: "Yeni şifre", kind: "password", required: true, hint: "En az 10 karakter." },
                  { name: "passwordConfirm", label: "Yeni şifre (tekrar)", kind: "password", required: true },
                ]}
                submitLabel="Şifreyi değiştir"
                resetOnDone
              />
            </Expander>
            <Expander title="E-posta adresi">
              <Body muted>{`Şu anki adres: ${data.profile.email}`}</Body>
              {data.profile.pendingEmail ? <Notice tone="warning">{`${data.profile.pendingEmail} adresine onay bağlantısı gönderildi.`}</Notice> : null}
              <ActionForm action="account.requestEmailChange" fields={[{ name: "newEmail", label: "Yeni e-posta", kind: "email", required: true }]} submitLabel="Onay bağlantısı gönder" resetOnDone />
            </Expander>
            <Card style={{ gap: space.sm }}>
              <Text style={type.heading}>İki adımlı doğrulama</Text>
              <Body muted>{data.twoFactor.enabled ? `Açık · ${data.twoFactor.recoveryCodesLeft} kurtarma kodu kaldı` : "Kapalı"}</Body>
              {!data.twoFactor.enabled ? <Button label="Kur" onPress={() => router.push("/setup-2fa")} /> : null}
            </Card>
            {data.twoFactor.enabled ? (
              <>
                {codes ? (
                  <Card style={{ gap: space.sm }}>
                    <Text style={type.heading}>Yeni kurtarma kodları</Text>
                    <Body muted>Bir kez gösterilir; eski kodlar artık geçmez.</Body>
                    <Text selectable style={type.body}>{codes.join("\n")}</Text>
                    <Button label="Kopyala" variant="secondary" onPress={() => void Clipboard.setStringAsync(codes.join("\n"))} />
                  </Card>
                ) : null}
                <Expander title="Yeni kurtarma kodları oluştur">
                  <ActionForm
                    action="account.regenerateRecoveryCodes"
                    fields={[
                      { name: "currentPassword", label: "Şifre", kind: "password", required: true },
                      { name: "code", label: "Doğrulama kodu", kind: "number", required: true },
                    ]}
                    submitLabel="Kodları oluştur"
                    onDone={(result) => setCodes(result?.result?.codes ?? null)}
                    resetOnDone
                  />
                </Expander>
                {!staff(data.profile.role) ? (
                  <Expander title="Doğrulamayı kapat">
                    <ActionForm
                      action="account.disableTwoFactor"
                      fields={[
                        { name: "currentPassword", label: "Şifre", kind: "password", required: true },
                        { name: "code", label: "Doğrulama kodu", kind: "number", required: true },
                      ]}
                      submitLabel="Kapat"
                      danger
                      confirm="İki adımlı doğrulama kapanır ve tüm oturumlar sonlanır."
                      onDone={() => void signOut({ callServer: false })}
                    />
                  </Expander>
                ) : (
                  <Body muted>Editör ve yönetici hesaplarında iki adımlı doğrulama kapatılamaz.</Body>
                )}
              </>
            ) : null}
          </>
        )}
      </ViewScreen>
    </>
  );
}
