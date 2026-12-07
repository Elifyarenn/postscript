/**
 * Profile tab (§2.1). Signed out: an invitation to sign in, the magazine
 * stays open. Signed in: the member's own summary, the account notices that
 * need action, and the doors to saved items, the anonymous box, notifications,
 * moderation (only when the server says so) and settings.
 */
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack, router } from "expo-router";
import { Bell, Bookmark, LogOut, MessageSquareDashed, Settings, Shield, Download } from "lucide-react-native";
import { Image } from "expo-image";
import { imageSource } from "@/api/client";
import type { Me } from "@/api/types";
import { Avatar, Body, Button, Card, Loading, OfflineBanner, RoleBadge, Title } from "@/components/ui";
import { BellButton } from "@/components/header-actions";
import { Group, LinkRow } from "@/components/account/rows";
import { INTERESTS } from "@/components/account/form";
import { AccountNotices } from "@/components/account/account-notices";
import { useSession } from "@/lib/session";
import { colors, fonts, radius, space } from "@/theme";

export default function ProfileTab() {
  const { signedIn, me, refreshMe } = useSession();
  return (
    <>
      <Stack.Screen options={{ headerRight: () => <BellButton /> }} />
      <OfflineBanner />
      {!signedIn ? <SignedOut /> : !me ? <Loading /> : <SignedIn me={me} onRefresh={refreshMe} />}
    </>
  );
}

function SignedOut() {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.paper }} contentContainerStyle={{ padding: space.lg, gap: space.lg }}>
      <Card>
        <Title level={2}>PostScript topluluğu</Title>
        <Body>
          Gönderi paylaşmak, yazarları takip etmek, mesajlaşmak ve yazıları kaydetmek için giriş yapın. Dergiyi okumak için hesap gerekmez.
        </Body>
        <Button label="Giriş yap" onPress={() => router.push({ pathname: "/auth/login", params: { returnTo: "/profil" } })} />
        <Button label="Hesap oluştur" variant="secondary" onPress={() => router.push({ pathname: "/auth/register", params: { returnTo: "/profil" } })} />
      </Card>
      <Button label="Dergiyi oku" variant="ghost" onPress={() => router.navigate("/dergi")} />
      <Button label="İndirilen sayılar" variant="ghost" onPress={() => router.push("/downloads")} />
    </ScrollView>
  );
}

function SignedIn({ me, onRefresh }: { me: Me; onRefresh: () => Promise<void> }) {
  const { signOut } = useSession();
  const handle = me.settings.username;
  const header = imageSource(me.settings.headerUrl);
  const interests = me.settings.interests
    .map((id) => INTERESTS.find((item) => item.id === id)?.label ?? id)
    .filter(Boolean);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={{ paddingBottom: space.xxl * 2, gap: space.lg }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => void onRefresh()} tintColor={colors.wine} />}
    >
      <View>
        <View style={styles.header}>
          {header ? <Image source={header} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel="Kapak fotoğrafı" /> : null}
        </View>
        <View style={styles.identity}>
          <View style={styles.avatarRing}>
            <Avatar username={handle} url={me.settings.avatarUrl} size={84} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" }}>
            <Title level={2}>{handle ? `@${handle}` : me.displayName}</Title>
            <RoleBadge role={me.role} isMainEditor={me.isMainEditor} />
          </View>
          {/* The real name is the owner's own data and appears only on their own screen */}
          {handle ? <Body muted>{me.displayName} · yalnızca siz görürsünüz</Body> : null}
          {me.settings.bio ? <Body>{me.settings.bio}</Body> : null}
          {interests.length ? (
            <View style={styles.chips}>
              {interests.map((label) => (
                <View key={label} style={styles.chip}>
                  <Text style={styles.chipText}>{label}</Text>
                </View>
              ))}
            </View>
          ) : null}
          <View style={{ flexDirection: "row", gap: space.sm }}>
            {handle ? (
              <Button compact label="Profilimi görüntüle" variant="secondary" onPress={() => router.push(`/u/${handle}`)} />
            ) : null}
            <Button compact label="Profili düzenle" variant="ghost" onPress={() => router.push("/settings/profile")} />
          </View>
        </View>
      </View>

      <View style={{ paddingHorizontal: space.lg, gap: space.md }}>
        <AccountNotices me={me} />
        <Group>
          <LinkRow label="Kaydedilenler" icon={<Bookmark color={colors.rule} size={20} />} onPress={() => router.push("/bookmarks")} />
          <LinkRow
            label="Bildirimler"
            icon={<Bell color={colors.rule} size={20} />}
            badge={me.unread.notifications}
            onPress={() => router.push("/notifications")}
          />
          <LinkRow
            label="Dergiye anonim mesaj"
            hint="Adınız olmadan PostScript'e yazın"
            icon={<MessageSquareDashed color={colors.rule} size={20} />}
            onPress={() => router.push("/anon")}
          />
          {me.canModerate ? (
            <LinkRow label="Moderasyon" hint="Raporlar ve kararlar" icon={<Shield color={colors.rule} size={20} />} onPress={() => router.push("/moderation")} />
          ) : null}
        </Group>
        <Group>
          <LinkRow label="İndirilen sayılar" hint="İnternetsiz okumak için kaydedilenler" icon={<Download color={colors.rule} size={20} />} onPress={() => router.push("/downloads")} />
          <LinkRow label="Ayarlar" icon={<Settings color={colors.rule} size={20} />} onPress={() => router.push("/settings")} />
          <LinkRow label="Çıkış yap" danger icon={<LogOut color={colors.danger} size={20} />} onPress={() => void signOut()} />
        </Group>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { height: 128, backgroundColor: colors.wine, overflow: "hidden" },
  identity: { paddingHorizontal: space.lg, marginTop: -42, gap: space.sm },
  avatarRing: { alignSelf: "flex-start", borderRadius: 46, borderWidth: 4, borderColor: colors.paper },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  chip: { borderWidth: 1, borderColor: colors.rule, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 2 },
  chipText: { fontFamily: fonts.body, fontSize: 13, color: colors.rule },
});
