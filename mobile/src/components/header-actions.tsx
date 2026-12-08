/** The bell (with unread count) and the wordmark used on tab roots (§2.2). */
import { View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Bell } from "lucide-react-native";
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
  if (!signedIn) return null;
  return (
    <View style={{ marginRight: 4 }}>
      <IconButton
        label="Bildirimler"
        badge={me?.unread.notifications ?? 0}
        icon={<Bell color={colors.paper} size={22} />}
        onPress={() => router.push("/notifications")}
      />
    </View>
  );
}
