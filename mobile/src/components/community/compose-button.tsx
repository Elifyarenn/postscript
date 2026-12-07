/** The floating "new post" button shown on the community and explore tabs (§2.1). */
import { Pressable, StyleSheet } from "react-native";
import { PenLine } from "lucide-react-native";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { colors, shadow } from "@/theme";
import { go } from "./hooks";

export function ComposeButton({ community }: { community?: string }) {
  const requireAuth = useRequireAuth();
  const target = community ? `/compose?community=${encodeURIComponent(community)}` : "/compose";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Yeni gönderi"
      onPress={() => {
        if (requireAuth(community ? `/community/${community}` : "/")) go(target);
      }}
      style={({ pressed }) => [styles.fab, shadow, pressed && { opacity: 0.85 }]}
    >
      <PenLine color={colors.onAccent} size={24} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: "absolute",
    right: 20,
    bottom: 24,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
});
