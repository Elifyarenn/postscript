/**
 * A bottom sheet on the system Modal: Android's back button and VoiceOver's
 * escape gesture close it, and focus returns to the control that opened it.
 */
import type { ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import { IconButton } from "@/components/ui";
import { colors, radius, space, type } from "@/theme";

export function Sheet({
  visible,
  title,
  onClose,
  children,
  reduceMotion,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  reduceMotion?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType={reduceMotion ? "none" : "slide"} onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Kapat" accessibilityRole="button" onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]} accessibilityViewIsModal>
          <View style={styles.head}>
            <Text accessibilityRole="header" style={[type.title, { flex: 1 }]} numberOfLines={2}>
              {title}
            </Text>
            <IconButton label="Kapat" icon={<X color={colors.ink} size={22} />} onPress={onClose} />
          </View>
          <ScrollView contentContainerStyle={{ gap: space.md, paddingBottom: space.lg }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
  sheet: {
    backgroundColor: colors.paper,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    maxHeight: "85%",
  },
  head: { flexDirection: "row", alignItems: "center", gap: space.sm, marginBottom: space.sm },
});
