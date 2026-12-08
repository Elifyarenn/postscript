/** Small community pieces: segments, member rows, the sign-in gate and an action sheet. */
import { type ReactNode } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { MemberListItem } from "@/api/types";
import { Avatar, Body, Button, RoleBadge, Title } from "@/components/ui";
import { colors, control, fonts, gutter, hitSize, radius, space, type } from "@/theme";
import { go } from "./hooks";

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (next: T) => void;
}) {
  return (
    <View style={styles.segments} accessibilityRole="tablist">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={option.label}
            onPress={() => onChange(option.value)}
            hitSlop={{ top: 4, bottom: 4 }}
            style={[styles.segment, active && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, active && styles.segmentTextActive]} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function MemberRow({ member, right, onPress }: { member: MemberListItem; right?: ReactNode; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`@${member.username} profili`}
      onPress={onPress ?? (() => go(`/u/${member.username}`))}
      style={({ pressed }) => [styles.memberRow, pressed && { backgroundColor: colors.surface }]}
    >
      <Avatar username={member.username} url={member.avatarUrl} size={control.avatar} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.handle} numberOfLines={1}>
          @{member.username}
        </Text>
        <View style={{ flexDirection: "row" }}>
          <RoleBadge role={member.role} isMainEditor={member.isMainEditor} />
        </View>
      </View>
      {right}
    </Pressable>
  );
}

/** Shown where a signed-out reader reaches a members-only area (§2.1). */
export function SignInGate({ title, body, returnTo }: { title: string; body: string; returnTo: string }) {
  return (
    <View style={styles.gate}>
      <Title level={2} style={{ textAlign: "center" }}>
        {title}
      </Title>
      <Body muted style={{ textAlign: "center" }}>
        {body}
      </Body>
      <Button label="Giriş yap" onPress={() => go(`/auth/login?returnTo=${encodeURIComponent(returnTo)}`)} />
      <Button label="Üye ol" variant="secondary" onPress={() => go("/auth/register")} />
    </View>
  );
}

export type SheetAction = { label: string; onPress: () => void; destructive?: boolean };

/** A bottom sheet for overflow menus; dangerous actions confirm on their own. */
export function ActionSheet({ visible, onClose, title, actions }: { visible: boolean; onClose: () => void; title?: string; actions: SheetAction[] }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Menüyü kapat" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + space.md }]}>
        {title ? <Text style={[type.caps, { padding: space.md }]}>{title}</Text> : null}
        {actions.map((action) => (
          <Pressable
            key={action.label}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            onPress={() => {
              onClose();
              // Let the sheet close before a confirmation dialog opens
              setTimeout(action.onPress, 250);
            }}
            style={({ pressed }) => [styles.sheetRow, pressed && { backgroundColor: colors.page }]}
          >
            <Text style={[styles.sheetText, action.destructive && { color: colors.danger }]}>{action.label}</Text>
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel="Vazgeç" onPress={onClose} style={styles.sheetRow}>
          <Text style={[styles.sheetText, { color: colors.muted }]}>Vazgeç</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  segments: {
    flexDirection: "row",
    marginHorizontal: gutter,
    marginVertical: space.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.rule,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  segment: { flex: 1, minHeight: control.compact + 4, alignItems: "center", justifyContent: "center", paddingHorizontal: space.sm },
  segmentActive: { backgroundColor: colors.accent },
  segmentText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.accent },
  segmentTextActive: { color: colors.onAccent },
  memberRow: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: gutter, paddingVertical: space.sm, minHeight: 56 },
  handle: { ...type.name, fontSize: 15 },
  gate: { flex: 1, alignItems: "stretch", justifyContent: "center", padding: space.xl, gap: space.md },
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, paddingTop: space.sm },
  sheetRow: { minHeight: hitSize + 4, justifyContent: "center", paddingHorizontal: gutter + space.sm },
  sheetText: { ...type.body, fontSize: 16 },
});
