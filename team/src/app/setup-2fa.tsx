/**
 * Mandatory second factor for editors and admins (D-048): until it is set up
 * the server treats the account as a member, so Team opens nothing else. On
 * success the server ends every session; the recovery codes are shown once and
 * the user signs in again with a code.
 */
import { useState } from "react";
import { Linking, View, Text } from "react-native";
import { Image } from "expo-image";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { Body, Button, Card, Notice, TextField, Title } from "@/components/ui";
import { ActionFeedback, ViewScreen } from "@/components/kit";
import { fieldErrorOf, useTeamAction, useView } from "@/lib/team";
import { useSession } from "@/lib/session";
import { space, type } from "@/theme";

type Account = { twoFactor: { enabled: boolean; setup: { secret: string; uri: string; qrPng: string } | null } };

export default function SetupTwoFactor() {
  const query = useView<Account>("account");
  const { signOut } = useSession();
  const enable = useTeamAction("account.enableTwoFactor");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [done, setDone] = useState<string[] | null>(null);

  if (done) {
    return (
      <View style={{ flex: 1, padding: 16, gap: space.lg }}>
        <Title>Doğrulama açıldı</Title>
        <Notice tone="success">Güvenlik için tüm oturumlar kapatıldı. Kimlik doğrulama uygulamanızdaki kodla yeniden giriş yapın.</Notice>
        {done.length > 0 ? (
          <Card style={{ gap: space.sm }}>
            <Text style={type.heading}>Kurtarma kodları</Text>
            <Body muted>Telefonunuzu kaybederseniz bu kodlarla girersiniz. Bir kez gösterilir; güvenli bir yere kaydedin.</Body>
            <Text selectable style={type.body}>{done.join("\n")}</Text>
            <Button label="Kodları kopyala" variant="secondary" onPress={() => void Clipboard.setStringAsync(done.join("\n"))} />
          </Card>
        ) : null}
        <Button
          label="Yeniden giriş yap"
          onPress={async () => {
            await signOut({ callServer: false });
            router.replace("/auth/login");
          }}
        />
      </View>
    );
  }

  return (
    <ViewScreen query={query}>
      {(data) =>
        data.twoFactor.setup ? (
          <>
            <Title>İki adımlı doğrulama zorunlu</Title>
            <Body muted>Editör ve yönetici hesapları panel işlemlerinden önce iki adımlı doğrulamayı kurar. Kimlik doğrulama uygulamanıza (Google Authenticator, Aegis, 1Password…) aşağıdaki anahtarı ekleyin.</Body>
            <Card style={{ alignItems: "center", gap: space.md }}>
              <Image source={{ uri: data.twoFactor.setup.qrPng }} style={{ width: 200, height: 200 }} accessibilityLabel="Kurulum karekodu" />
              <Text selectable style={type.name}>{data.twoFactor.setup.secret}</Text>
              <Button label="Kimlik doğrulama uygulamasında aç" variant="secondary" onPress={() => void Linking.openURL(data.twoFactor.setup!.uri).catch(() => {})} />
              <Button label="Anahtarı kopyala" variant="ghost" onPress={() => void Clipboard.setStringAsync(data.twoFactor.setup!.secret)} />
            </Card>
            <TextField label="Mevcut şifre" value={password} onChangeText={setPassword} secure error={fieldErrorOf(enable.error, "currentPassword")} />
            <TextField label="Uygulamadaki 6 haneli kod" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} error={fieldErrorOf(enable.error, "code")} />
            <ActionFeedback error={enable.error} message={null} />
            <Button
              label="Doğrulamayı aç"
              loading={enable.pending}
              disabled={!password || code.trim().length < 6}
              onPress={async () => {
                const result = await enable.run({ currentPassword: password, pendingSecret: data.twoFactor.setup!.secret, code: code.trim() });
                if (result) setDone(result.result?.codes ?? []);
              }}
            />
            <Button label="Çıkış yap" variant="ghost" onPress={() => void signOut()} />
          </>
        ) : (
          <Notice tone="info">Doğrulama zaten açık. Yeniden giriş yapın.</Notice>
        )
      }
    </ViewScreen>
  );
}
