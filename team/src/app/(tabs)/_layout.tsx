/**
 * The four tabs plus the overview (TEAM_APP §3): Genel Bakış, İşlerim, Sayılar,
 * Duyurular, Hesap. Every other module sits under "Tüm işler" in the header.
 */
import { Tabs } from "expo-router/js-tabs";
import { Briefcase, CircleUser, House, Library, Megaphone } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HeaderActions } from "@/components/team/header";
import { useSession } from "@/lib/session";
import { colors, control, fonts, onDarkMuted } from "@/theme";

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { team } = useSession();
  const pending = team?.counts.pendingAnnouncements ?? 0;
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.night, height: insets.top + control.header },
        headerTintColor: colors.paper,
        headerTitleStyle: { fontFamily: fonts.display, fontSize: 18 },
        headerShadowVisible: false,
        headerRight: () => <HeaderActions />,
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
      <Tabs.Screen name="index" options={{ title: "Genel Bakış", tabBarIcon: ({ color }) => <House color={color} size={control.tabIcon} /> }} />
      <Tabs.Screen name="islerim" options={{ title: "İşlerim", tabBarIcon: ({ color }) => <Briefcase color={color} size={control.tabIcon} /> }} />
      <Tabs.Screen name="sayilar" options={{ title: "Sayılar", tabBarIcon: ({ color }) => <Library color={color} size={control.tabIcon} /> }} />
      <Tabs.Screen
        name="duyurular"
        options={{
          title: "Duyurular",
          tabBarBadge: pending > 0 ? pending : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.wine, color: colors.onAccent },
          tabBarIcon: ({ color }) => <Megaphone color={color} size={control.tabIcon} />,
        }}
      />
      <Tabs.Screen name="hesap" options={{ title: "Hesap", tabBarIcon: ({ color }) => <CircleUser color={color} size={control.tabIcon} /> }} />
    </Tabs>
  );
}

// A screen that throws shows its error instead of closing the app
export { CrashScreen as ErrorBoundary } from "@/components/crash-screen";
