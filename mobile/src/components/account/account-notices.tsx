import { View } from "react-native";
import { router } from "expo-router";
import { User } from "lucide-react-native";
import type { Me } from "@/api/types";
import { Body, Button, Notice } from "@/components/ui";
import { colors, space } from "@/theme";

/** The account states that block something until the member acts (G: kısıtlı erişim). */
export function AccountNotices({ me }: { me: Me }) {
  return (
    <>
      {me.twoFactorSetupRequired ? (
        <Notice tone="warning" title="İki adımlı doğrulama gerekli">
          <View style={{ gap: space.sm }}>
            <Body>Editör ve yönetici yetkileri iki adımlı doğrulama açılana kadar kullanılamaz.</Body>
            <Button compact label="Şimdi kur" onPress={() => router.push("/settings/security")} />
          </View>
        </Notice>
      ) : null}
      {!me.settings.username ? (
        <Notice tone="info" title="Kullanıcı adı seçin">
          <View style={{ gap: space.sm }}>
            <Body>Gönderi paylaşmak, takip etmek ve mesajlaşmak için bir kullanıcı adı gerekir.</Body>
            <Button compact label="Kullanıcı adı seç" icon={<User color={colors.onAccent} size={16} />} onPress={() => router.push("/auth/username")} />
          </View>
        </Notice>
      ) : null}
      {me.kvkk?.needsNotice ? (
        <Notice tone="info" title="Aydınlatma metni güncellendi">
          <View style={{ gap: space.sm }}>
            <Body>{me.kvkk.title}</Body>
            <Button compact label="Oku" variant="secondary" onPress={() => router.push("/settings/kvkk")} />
          </View>
        </Notice>
      ) : null}
      {me.deletionRequestedAt ? (
        <Notice tone="danger" title="Hesap silme talebi var">
          <View style={{ gap: space.sm }}>
            <Body>Hesabınız 30 günlük süre dolunca silinecek. Bu sürede talebinizi geri alabilirsiniz.</Body>
            <Button compact label="Talebi gör" variant="secondary" onPress={() => router.push("/settings/deletion")} />
          </View>
        </Notice>
      ) : null}
      {me.isBanned ? <Notice tone="danger" title="Hesap kısıtlı">Topluluk işlemleriniz moderatör kararıyla kısıtlandı.</Notice> : null}
    </>
  );
}
