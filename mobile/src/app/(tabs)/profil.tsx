/**
 * Profil tab (§2.1). Signed in, it is the member's own community profile:
 * cover, avatar, bio, counts and the post tabs. The settings icon at the top
 * right holds what used to be listed here: saved items, the anonymous box,
 * moderation (only when the server says so), downloaded issues, account
 * settings and sign-out. Signed out, an invitation to sign in; the magazine
 * stays open.
 */
import { ComposeButton } from "@/components/community/compose-button";
import { useState } from "react";
import { Alert, ScrollView, View } from "react-native";
import { Stack, router } from "expo-router";
import { Settings } from "lucide-react-native";
import type { Me } from "@/api/types";
import { Body, Button, IconButton, Loading, OfflineBanner, Title } from "@/components/ui";
import { BellButton } from "@/components/header-actions";
import { AccountNotices } from "@/components/account/account-notices";
import { MemberProfile } from "@/components/community/member-profile";
import { ActionSheet, type SheetAction } from "@/components/community/widgets";
import { useSession } from "@/lib/session";
import { colors, gutter, space } from "@/theme";

export default function ProfileTab() {
  const { signedIn, me, signOut } = useSession();
  const [menu, setMenu] = useState(false);

  const actions: SheetAction[] = me
    ? [
        { label: "Kaydedilenler", onPress: () => router.push("/bookmarks") },
        { label: "Dergiye anonim mesaj", onPress: () => router.push("/anon") },
        ...(me.canModerate ? [{ label: "Moderasyon", onPress: () => router.push("/moderation") }] : []),
        { label: "İndirilen sayılar", onPress: () => router.push("/downloads") },
        { label: "Hesap ayarları", onPress: () => router.push("/settings") },
        {
          label: "Çıkış yap",
          destructive: true,
          onPress: () =>
            Alert.alert("Çıkış yapılsın mı?", undefined, [
              { text: "Vazgeç", style: "cancel" },
              { text: "Çıkış yap", style: "destructive", onPress: () => void signOut() },
            ]),
        },
      ]
    : [];

  return (
    <>
      <Stack.Screen
        options={{
          headerTitle: me?.settings.username ?? "Profil",
          headerRight: () =>
            signedIn ? (
              <View style={{ flexDirection: "row" }}>
                <BellButton />
                <IconButton label="Ayarlar ve diğerleri" icon={<Settings color={colors.paper} size={22} />} onPress={() => setMenu(true)} />
              </View>
            ) : null,
        }}
      />
      {!signedIn ? (
        <>
          <OfflineBanner />
          <SignedOut />
        </>
      ) : !me ? (
        <Loading />
      ) : me.settings.username ? (
        <MemberProfile username={me.settings.username.toLowerCase()} embedded={{ notices: <AccountNotices me={me} /> }} />
      ) : (
        <NoUsername me={me} />
      )}
      {signedIn && me?.settings.username ? <ComposeButton /> : null}
      <ActionSheet visible={menu} onClose={() => setMenu(false)} actions={actions} />
    </>
  );
}

/** A profile needs a username first; until then the notices and the way to choose one. */
function NoUsername({ me }: { me: Me }) {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.paper }} contentContainerStyle={{ padding: gutter, gap: space.md }}>
      <AccountNotices me={me} />
      <Title level={2}>Bir kullanıcı adı seçin</Title>
      <Body muted>Topluluk profiliniz kullanıcı adınızla açılır.</Body>
      <Button label="Kullanıcı adı seç" onPress={() => router.push("/auth/username?returnTo=/profil")} />
    </ScrollView>
  );
}

function SignedOut() {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.paper }} contentContainerStyle={{ padding: gutter, gap: space.md }}>
      <Title level={2}>PostScript topluluğu</Title>
      <Body>Gönderi paylaşmak, yazarları takip etmek, mesajlaşmak ve yazıları kaydetmek için giriş yapın. Dergiyi okumak için hesap gerekmez.</Body>
      <Button label="Giriş yap" onPress={() => router.push({ pathname: "/auth/login", params: { returnTo: "/profil" } })} />
      <Button label="Hesap oluştur" variant="secondary" onPress={() => router.push({ pathname: "/auth/register", params: { returnTo: "/profil" } })} />
      <Button label="Dergiyi oku" variant="ghost" onPress={() => router.navigate("/dergi")} />
      <Button label="İndirilen sayılar" variant="ghost" onPress={() => router.push("/downloads")} />
    </ScrollView>
  );
}
