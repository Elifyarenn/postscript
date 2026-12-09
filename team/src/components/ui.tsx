/**
 * The app's building blocks in PostScript's look: warm paper, burgundy ink,
 * serif type, thin rules. Every pressable has an accessible name and at least
 * a 48 dp target; loading/empty/error states share one component so no screen
 * ships without them.
 */
import { forwardRef, useState, type ComponentRef, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { Image } from "expo-image";
import { AlertCircle, Eye, EyeOff, WifiOff } from "lucide-react-native";
import { errorMessage, imageSource, isApiError } from "@/api/client";
import type { Role } from "@/api/types";
import { useOnline } from "@/hooks/use-online";
import { colors, control, fonts, gutter, hitSize, radius, space, type } from "@/theme";

/* Text ---------------------------------------------------------------- */

export function Title({ children, style, level = 1 }: { children: ReactNode; style?: StyleProp<TextStyle>; level?: 1 | 2 }) {
  return (
    <Text accessibilityRole="header" style={[level === 1 ? type.display : type.title, style]} maxFontSizeMultiplier={1.6}>
      {children}
    </Text>
  );
}

export function Body({ children, style, muted, numberOfLines }: { children: ReactNode; style?: StyleProp<TextStyle>; muted?: boolean; numberOfLines?: number }) {
  return (
    <Text style={[muted ? type.small : type.body, style]} numberOfLines={numberOfLines}>
      {children}
    </Text>
  );
}

export function Caps({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[type.caps, style]}>{children}</Text>;
}

export function Rule({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: StyleSheet.hairlineWidth * 2, backgroundColor: colors.line }, style]} />;
}

/* Buttons -------------------------------------------------------------- */

type ButtonProps = Omit<PressableProps, "children" | "style"> & {
  label: string;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
};

export function Button({ label, variant = "primary", loading, disabled, icon, style, compact, ...rest }: ButtonProps) {
  const off = disabled || loading;
  const palette = {
    primary: { bg: colors.accent, fg: colors.onAccent, border: colors.accent },
    secondary: { bg: "transparent", fg: colors.accent, border: colors.accent },
    ghost: { bg: "transparent", fg: colors.accent, border: "transparent" },
    danger: { bg: colors.danger, fg: colors.onAccent, border: colors.danger },
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      hitSlop={compact ? (hitSize - control.compact) / 2 : undefined}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        { backgroundColor: palette.bg, borderColor: palette.border, opacity: off ? 0.55 : pressed ? 0.8 : 1 },
        style,
      ]}
      {...rest}
    >
      {loading ? <ActivityIndicator color={palette.fg} /> : icon}
      <Text style={[styles.buttonLabel, compact && styles.buttonLabelCompact, { color: palette.fg }]} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </Pressable>
  );
}

export function IconButton({
  label,
  icon,
  onPress,
  disabled,
  badge,
  style,
}: {
  label: string;
  icon: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  badge?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge} okunmamış` : label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, { opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }, style]}
    >
      {icon}
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge > 99 ? "99+" : badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/* Inputs --------------------------------------------------------------- */

type FieldProps = TextInputProps & { label: string; error?: string | null; hint?: string | null; secure?: boolean; counter?: { max: number } };

export const TextField = forwardRef<ComponentRef<typeof TextInput>, FieldProps>(function TextField(
  { label, error, hint, secure, counter, style, value, ...rest },
  ref,
) {
  const [hidden, setHidden] = useState(true);
  const length = typeof value === "string" ? value.length : 0;
  return (
    <View style={{ gap: space.xs }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={[styles.field, error ? { borderColor: colors.danger } : null]}>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={hint ?? undefined}
          placeholderTextColor={colors.muted}
          secureTextEntry={secure && hidden}
          style={[styles.input, style]}
          value={value}
          {...rest}
        />
        {secure ? (
          <IconButton
            label={hidden ? "Şifreyi göster" : "Şifreyi gizle"}
            icon={hidden ? <Eye color={colors.muted} size={20} /> : <EyeOff color={colors.muted} size={20} />}
            onPress={() => setHidden((current) => !current)}
          />
        ) : null}
      </View>
      {counter ? (
        <Text style={[styles.hint, length > counter.max && { color: colors.danger }]} accessibilityLiveRegion="polite">
          {counter.max - length} karakter kaldı
        </Text>
      ) : null}
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
});

export function Checkbox({ label, checked, onChange, children }: { label: string; checked: boolean; onChange: (next: boolean) => void; children?: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={() => onChange(!checked)}
      style={styles.checkRow}
    >
      <View style={[styles.checkBox, checked && { backgroundColor: colors.accent }]}>
        {checked ? <Text style={{ color: colors.onAccent, fontSize: 14 }}>✓</Text> : null}
      </View>
      <View style={{ flex: 1 }}>{children ?? <Body>{label}</Body>}</View>
    </Pressable>
  );
}

/* Layout --------------------------------------------------------------- */

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/**
 * On a wide screen (iPad, landscape) a page keeps a readable column in the
 * middle instead of stretching every line across the glass (D-413).
 */
export const readable: ViewStyle = { width: "100%", maxWidth: 760, alignSelf: "center" };

/** A scrolling form/page body that stays clear of the keyboard. */
export function Page({ children, contentStyle }: { children: ReactNode; contentStyle?: StyleProp<ViewStyle> }) {
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={[{ padding: gutter, gap: space.lg, paddingBottom: space.xxl * 2 }, readable, contentStyle]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
    >
      {children}
    </ScrollView>
  );
}

export function Notice({ tone = "info", title, children }: { tone?: "info" | "warning" | "danger" | "success"; title?: string; children?: ReactNode }) {
  const color = { info: colors.rule, warning: colors.warning, danger: colors.danger, success: colors.success }[tone];
  return (
    <View style={[styles.notice, { borderLeftColor: color }]} accessibilityRole="alert">
      {title ? <Text style={[type.heading, { color }]}>{title}</Text> : null}
      {typeof children === "string" ? <Body>{children}</Body> : children}
    </View>
  );
}

/* People --------------------------------------------------------------- */

export function Avatar({ username, url, size = 40 }: { username: string | null; url: string | null; size?: number }) {
  const source = imageSource(url);
  const initial = (username ?? "?").slice(0, 1).toUpperCase();
  return (
    <View
      accessible
      accessibilityLabel={username ? `@${username} profil fotoğrafı` : "Profil fotoğrafı"}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.wine, overflow: "hidden", alignItems: "center", justifyContent: "center" }}
    >
      {source ? (
        <Image source={source} style={{ width: size, height: size }} contentFit="cover" transition={150} accessible={false} />
      ) : (
        <Text style={{ color: colors.onAccent, fontFamily: fonts.display, fontSize: size * 0.45 }}>{initial}</Text>
      )}
    </View>
  );
}

const ROLE_LABEL: Record<Role, string | null> = { user: null, writer: "Yazar", editor: "Editör", admin: "Yönetici" };

export function RoleBadge({ role, isMainEditor }: { role: Role; isMainEditor?: boolean }) {
  const label = isMainEditor && role === "editor" ? "Ana editör" : ROLE_LABEL[role];
  if (!label) return null;
  return (
    <View style={styles.roleBadge}>
      <Text style={styles.roleText}>{label}</Text>
    </View>
  );
}

/* States --------------------------------------------------------------- */

export function Loading({ label = "Yükleniyor" }: { label?: string }) {
  return (
    <View style={styles.state} accessibilityLabel={label} accessibilityRole="progressbar">
      <ActivityIndicator color={colors.wine} size="large" />
    </View>
  );
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={styles.state}>
      <Text style={[type.title, { textAlign: "center" }]}>{title}</Text>
      {body ? <Body muted style={{ textAlign: "center" }}>{body}</Body> : null}
      {action ? <Button label={action.label} variant="secondary" onPress={action.onPress} /> : null}
    </View>
  );
}

/**
 * Tells network, rate limit, permission, missing and withdrawn apart, and
 * offers a retry only when one can help.
 */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  let title = "Bir sorun oluştu";
  if (isApiError(error)) {
    if (error.code === "network" || error.code === "timeout") title = "Bağlantı yok";
    else if (error.code === "not_found") title = "Bulunamadı";
    else if (error.code === "gone") title = "Bu içerik geri çekildi";
    else if (error.code === "forbidden") title = "Erişim yok";
    else if (error.code === "rate_limited") title = "Biraz bekleyin";
    else if (error.code === "unauthorized") title = "Oturum gerekli";
  }
  const canRetry = onRetry && (!isApiError(error) || error.retryable);
  return (
    <View style={styles.state}>
      <AlertCircle color={colors.rule} size={32} />
      <Text style={[type.title, { textAlign: "center" }]}>{title}</Text>
      <Body muted style={{ textAlign: "center" }}>
        {errorMessage(error)}
      </Body>
      {canRetry ? <Button label="Tekrar dene" variant="secondary" onPress={onRetry} /> : null}
    </View>
  );
}

/** A thin bar shown while the phone is offline. */
export function OfflineBanner({ stale }: { stale?: boolean }) {
  const online = useOnline();
  if (online) return null;
  return (
    <View style={styles.offline} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <WifiOff color={colors.onAccent} size={16} />
      <Text style={styles.offlineText}>{stale ? "Çevrimdışı: gösterilen içerik güncel olmayabilir." : "Çevrimdışısınız."}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: control.height,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
  },
  buttonCompact: { minHeight: control.compact, paddingHorizontal: space.md, borderRadius: radius.pill },
  buttonLabel: { fontFamily: fonts.bodySemi, fontSize: 15 },
  buttonLabelCompact: { fontSize: 13 },
  iconButton: { minWidth: hitSize, minHeight: hitSize, alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute",
    top: 6,
    right: 4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.wine,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: colors.onAccent, fontSize: 11, fontFamily: fonts.bodySemi },
  fieldLabel: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  field: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    minHeight: control.height,
  },
  input: { flex: 1, paddingHorizontal: space.md, paddingVertical: space.sm, fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  hint: { ...type.meta },
  error: { ...type.meta, color: colors.danger },
  checkRow: { flexDirection: "row", gap: space.md, alignItems: "flex-start", minHeight: hitSize, paddingVertical: space.xs },
  checkBox: {
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, padding: space.md, gap: space.sm },
  notice: { backgroundColor: colors.surface, borderLeftWidth: 4, padding: space.md, gap: space.xs, borderRadius: radius.sm },
  roleBadge: { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.rule, borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 1 },
  roleText: { fontFamily: fonts.bodySemi, fontSize: 11, color: colors.rule },
  state: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl, gap: space.md, minHeight: 200 },
  offline: { flexDirection: "row", gap: space.sm, alignItems: "center", backgroundColor: colors.night, paddingHorizontal: gutter, paddingVertical: space.sm },
  offlineText: { color: colors.onAccent, fontFamily: fonts.body, fontSize: 13, flex: 1 },
});
