/**
 * Hızlı işlemler (D-413): the one or two things each duty does most, one tap
 * from the overview. Only what this account's panels already open is shown;
 * the screens behind them keep their own server checks.
 */
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { BellRing, Brush, ClipboardCheck, FilePlus2, Lightbulb, Megaphone, UserPlus, type LucideIcon } from "lucide-react-native";
import { useTeam } from "@/lib/session";
import type { TeamMe } from "@/api/types";
import { colors, fonts, radius, space } from "@/theme";

type QuickAction = { key: string; label: string; path: string; Icon: LucideIcon };

export function quickActionsFor(team: Pick<TeamMe, "panels" | "me">): QuickAction[] {
  const list: QuickAction[] = [];
  if (team.panels.writer && team.me.writerStatus === "active") {
    list.push({ key: "new-article", label: "Yeni yazı", path: "/writer/new-article", Icon: FilePlus2 });
    list.push({ key: "topic", label: "Konu öner", path: "/writer/topics", Icon: Lightbulb });
  }
  if (team.panels.editor) {
    list.push({ key: "review", label: "İncelenecekler", path: "/editor/articles", Icon: ClipboardCheck });
    list.push({ key: "announcements", label: "Duyurular", path: "/duyurular", Icon: Megaphone });
  }
  if (team.panels.illustrator) list.push({ key: "drawings", label: "Çizimlerim", path: "/cizer/drawings", Icon: Brush });
  if (team.panels.admin) {
    list.push({ key: "push", label: "Bildirim gönder", path: "/admin/notifications", Icon: BellRing });
    list.push({ key: "applications", label: "Başvurular", path: "/admin/applications", Icon: UserPlus });
  }
  // One button per place, the first duty's label winning
  const seen = new Set<string>();
  return list.filter((item) => (seen.has(item.path) ? false : (seen.add(item.path), true))).slice(0, 6);
}

export function QuickActions() {
  const team = useTeam();
  const actions = quickActionsFor(team);
  if (actions.length === 0) return null;
  return (
    <View accessibilityRole="toolbar" accessibilityLabel="Hızlı işlemler" style={styles.row}>
      {actions.map(({ key, label, path, Icon }) => (
        <Pressable
          key={key}
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={() => router.push(path as never)}
          style={({ pressed }) => [styles.chip, pressed && { opacity: 0.7 }]}
        >
          <Icon color={colors.wine} size={18} />
          <Text style={styles.label}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.page,
    borderWidth: 1,
    borderColor: colors.line,
  },
  label: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
});
