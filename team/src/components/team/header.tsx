/** The top bar's right side on every tab: the inbox bell and the "Tüm işler" menu. */
import { View } from "react-native";
import { router } from "expo-router";
import { Bell, LayoutGrid } from "lucide-react-native";
import { IconButton } from "@/components/ui";
import { useSession } from "@/lib/session";
import { colors, control } from "@/theme";

export function HeaderActions() {
  const { team } = useSession();
  const unread = team?.counts.unreadNotifications ?? 0;
  return (
    <View style={{ flexDirection: "row", marginRight: 4 }}>
      <IconButton label="Bildirimler" badge={unread} icon={<Bell color={colors.paper} size={control.tabIcon} />} onPress={() => router.push("/notifications")} />
      <IconButton label="Tüm işler" icon={<LayoutGrid color={colors.paper} size={control.tabIcon} />} onPress={() => router.push("/menu")} />
    </View>
  );
}
