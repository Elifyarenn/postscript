/** F3 / F4. The settings hub: community settings first, then account and security. */
import { Stack, router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Body, Page } from "@/components/ui";
import { Group, LinkRow } from "@/components/account/rows";
import { SignedInGate } from "@/components/account/signed-in-gate";
import { AccountNotices } from "@/components/account/account-notices";
import { SITE_ORIGIN, APP_VERSION } from "@/lib/config";
import { useSession } from "@/lib/session";

const DM_LABEL = { everyone: "Herkes", following: "Takip ettiklerim", nobody: "Kimse" } as const;

export default function SettingsScreen() {
  const { signOut } = useSession();
  return (
    <>
      <Stack.Screen options={{ title: "Ayarlar" }} />
      <SignedInGate>
        {(me) => (
          <Page>
            <AccountNotices me={me} />
            <Group title="Topluluk">
              <LinkRow label="Profil" hint="Fotoğraflar, biyografi, ilgi alanları" onPress={() => router.push("/settings/profile")} />
              <LinkRow
                label="Kullanıcı adı"
                hint={me.settings.username ? `@${me.settings.username}` : "Henüz seçilmedi"}
                onPress={() => router.push("/auth/username")}
              />
              <LinkRow label="Gizlilik ve mesajlar" hint={`Mesaj gönderebilecekler: ${DM_LABEL[me.settings.dmPolicy]}`} onPress={() => router.push("/settings/privacy")} />
              <LinkRow label="Engellenen hesaplar" onPress={() => router.push("/settings/blocked")} />
              <LinkRow label="Bildirimler" hint="Telefon bildirimleri ve kategoriler" onPress={() => router.push("/settings/notifications")} />
            </Group>
            <Group title="Hesap ve güvenlik">
              <LinkRow label="E-posta ve şifre" hint={me.email} onPress={() => router.push("/settings/account")} />
              <LinkRow
                label="İki adımlı doğrulama"
                hint={me.totpEnabled ? "Açık" : me.twoFactorSetupRequired ? "Gerekli, kapalı" : "Kapalı"}
                onPress={() => router.push("/settings/security")}
              />
              <LinkRow label="Açık oturumlar" onPress={() => router.push("/settings/sessions")} />
              <LinkRow label="Aydınlatma metni" hint={me.kvkk?.needsNotice ? "Güncellendi, okunmadı" : null} onPress={() => router.push("/settings/kvkk")} />
              <LinkRow label="Hesabı sil" danger onPress={() => router.push("/settings/deletion")} />
            </Group>
            <Group title="PostScript">
              <LinkRow label="Kullanım şartları" onPress={() => void WebBrowser.openBrowserAsync(`${SITE_ORIGIN}/kullanim-sartlari`)} />
              <LinkRow label="Künye ve iletişim" onPress={() => void WebBrowser.openBrowserAsync(`${SITE_ORIGIN}/kunye`)} />
              <LinkRow label="Çıkış yap" danger onPress={() => void signOut()} />
            </Group>
            <Body muted style={{ textAlign: "center" }}>{`PostScript ${APP_VERSION}`}</Body>
          </Page>
        )}
      </SignedInGate>
    </>
  );
}
