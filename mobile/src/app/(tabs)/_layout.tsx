/**
 * The five tabs (MOBILE_APP §2.1). Each tab root keeps its own scroll and
 * state because the tab navigator keeps visited screens mounted. Unread
 * counts come from the shared `me` query.
 */
import { Tabs } from "expo-router/js-tabs";
import { BookOpen, Compass, Mail, User, Users } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/lib/session";
import { colors, control, fonts, onDarkMuted } from "@/theme";

export default function TabsLayout() {
  const { me } = useSession();
  const unreadMessages = me?.unread.conversations ?? 0;
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        // Bar heights exclude the safe areas, which are added on top
        headerStyle: { backgroundColor: colors.night, height: insets.top + control.header },
        headerTintColor: colors.paper,
        headerTitleStyle: { fontFamily: fonts.display, fontSize: 18 },
        headerShadowVisible: false,
        tabBarStyle: {
          backgroundColor: colors.night,
          borderTopColor: colors.strip,
          height: control.tabBar + insets.bottom,
          paddingTop: 6,
          paddingBottom: insets.bottom + 6,
        },
        tabBarActiveTintColor: colors.paper,
        tabBarInactiveTintColor: onDarkMuted,
        tabBarLabelStyle: { fontFamily: fonts.bodySemi, fontSize: 11 },
        sceneStyle: { backgroundColor: colors.paper },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: "Topluluk", tabBarIcon: ({ color }) => <Users color={color} size={control.tabIcon} /> }}
      />
      <Tabs.Screen
        name="kesfet"
        options={{ title: "Keşfet", tabBarIcon: ({ color }) => <Compass color={color} size={control.tabIcon} /> }}
      />
      <Tabs.Screen
        name="dergi"
        options={{ title: "Dergi", tabBarIcon: ({ color }) => <BookOpen color={color} size={control.tabIcon} /> }}
      />
      <Tabs.Screen
        name="mesajlar"
        options={{
          title: "Mesajlar",
          tabBarBadge: unreadMessages > 0 ? (unreadMessages > 99 ? "99+" : unreadMessages) : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.wine, color: colors.onAccent },
          tabBarIcon: ({ color }) => <Mail color={color} size={control.tabIcon} />,
        }}
      />
      <Tabs.Screen
        name="profil"
        options={{ title: "Profil", tabBarIcon: ({ color }) => <User color={color} size={control.tabIcon} /> }}
      />
    </Tabs>
  );
}
