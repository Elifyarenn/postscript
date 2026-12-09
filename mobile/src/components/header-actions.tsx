/** The bell (with unread count) and the wordmark used on tab roots (§2.2). */
import { View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Bell, Search } from "lucide-react-native";
import { useSession } from "@/lib/session";
import { colors } from "@/theme";
import { IconButton } from "./ui";

export function Wordmark() {
  return (
    <Image
      source={require("../../assets/wordmark.png")}
      style={{ width: 120, height: 24 }}
      contentFit="contain"
      // The light paper of the page, on the dark bar
      tintColor={colors.paper}
      accessibilityLabel="PostScript"
      accessible
    />
  );
}

export function BellButton() {
  const { signedIn, me } = useSession();
  // Search is open to guests too (articles); the bell only to members (D-412)
  const search = <IconButton label="Ara" icon={<Search color={colors.paper} size={22} />} onPress={() => router.push("/search")} />;
  if (!signedIn) return <View style={{ marginRight: 4 }}>{search}</View>;
  return (
    <View style={{ marginRight: 4, flexDirection: "row" }}>
      {search}
      <IconButton
        label="Bildirimler"
        badge={me?.unread.notifications ?? 0}
        icon={<Bell color={colors.paper} size={22} />}
        onPress={() => router.push("/notifications")}
      />
    </View>
  );
}
