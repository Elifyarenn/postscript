/** Hesap: the account, its security, this phone's notifications, the guides, sign-out. */
import { Alert, Text, View, ScrollView } from "react-native";
import { router } from "expo-router";
import { Body, Button, Card, readable } from "@/components/ui";
import { Row, Section } from "@/components/kit";
import { useSession, useTeam } from "@/lib/session";
import { ROLE_LABELS } from "@/lib/labels";
import { APP_VERSION } from "@/lib/config";
import { colors, gutter, space, type } from "@/theme";

export default function Account() {
  const team = useTeam();
  const { signOut } = useSession();
  return (
    <ScrollView style={{ backgroundColor: colors.paper }} contentContainerStyle={[{ padding: gutter, gap: space.lg, paddingBottom: space.xxl * 2 }, readable]}>
      <Card style={{ gap: 2 }}>
        <Text style={type.title}>{team.me.displayName}</Text>
        {team.me.penName ? <Text style={type.italic}>{team.me.penName}</Text> : null}
        <Body muted>{`${team.me.email} · ${ROLE_LABELS[team.me.role] ?? team.me.role}${team.me.isMainEditor ? " · Ana editör" : ""}${team.me.isIllustrator ? " · Tasarımcı" : ""}`}</Body>
      </Card>
      <Section title="Hesap">
        <Row title="Profil ve iletişim" subtitle="Ad, mahlas, telefon, doğum tarihi, bağlantılar" onPress={() => router.push("/account/profile")} />
        <Row title="Güvenlik" subtitle="Şifre, e-posta, iki adımlı doğrulama" onPress={() => router.push("/account/security")} />
        <Row title="Oturumlar ve cihazlar" onPress={() => router.push("/account/sessions")} />
        <Row title="Bildirimler" subtitle="Bu telefonda Team bildirimleri ve türleri" onPress={() => router.push("/account/notifications")} />
        <Row title="Görev, KVKK ve hesap silme" onPress={() => router.push("/account/privacy")} />
      </Section>
      <Section title="Yardım">
        <Row title="Kullanım rehberi" subtitle="Görevinize göre panel rehberi" onPress={() => router.push("/guide")} />
      </Section>
      <Button
        label="Çıkış yap"
        variant="secondary"
        onPress={() =>
          Alert.alert("Çıkış yapılsın mı?", "Bu telefondaki Team oturumu kapanır ve bildirimler durur. Okur uygulamasındaki oturumunuz etkilenmez.", [
            { text: "Vazgeç", style: "cancel" },
            { text: "Çıkış yap", style: "destructive", onPress: () => void signOut() },
          ])
        }
      />
      <View style={{ alignItems: "center" }}>
        <Text style={type.meta}>{`PostScript Team ${APP_VERSION}`}</Text>
      </View>
    </ScrollView>
  );
}
