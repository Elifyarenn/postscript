/**
 * The five tabs (MOBILE_APP §2.1). Each tab root keeps its own scroll and
 * state because the tab navigator keeps visited screens mounted. Unread
 * counts come from the shared `me` query.
 */
import { Tabs } from "expo-router/js-tabs";
import { BookOpen, Compass, Mail, User, Users } from "lucide-react-native";
import { useSession } from "@/lib/session";
import { colors, fonts } from "@/theme";

export default function TabsLayout() {
  const { me } = useSession();
  const unreadMessages = me?.unread.conversations ?? 0;
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.night },
        headerTintColor: colors.onAccent,
        headerTitleStyle: { fontFamily: fonts.display, fontSize: 20 },
        tabBarStyle: { backgroundColor: colors.night, borderTopColor: colors.strip },
        tabBarActiveTintColor: colors.paper,
        tabBarInactiveTintColor: "#B9A19B",
        tabBarLabelStyle: { fontFamily: fonts.body, fontSize: 12 },
        sceneStyle: { backgroundColor: colors.paper },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: "Topluluk", tabBarIcon: ({ color, size }) => <Users color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="kesfet"
        options={{ title: "Keşfet", tabBarIcon: ({ color, size }) => <Compass color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="dergi"
        options={{ title: "Dergi", tabBarIcon: ({ color, size }) => <BookOpen color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="mesajlar"
        options={{
          title: "Mesajlar",
          tabBarBadge: unreadMessages > 0 ? (unreadMessages > 99 ? "99+" : unreadMessages) : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.wine, color: colors.onAccent },
          tabBarIcon: ({ color, size }) => <Mail color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="profil"
        options={{ title: "Profil", tabBarIcon: ({ color, size }) => <User color={color} size={size} /> }}
      />
    </Tabs>
  );
}
