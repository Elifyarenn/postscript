/**
 * The Team screens' building blocks: a refreshable screen around one view,
 * list rows, status badges, filter chips, forms that post to a panel action
 * and action buttons that ask first when the step cannot be undone.
 */
import { useState, type ReactNode } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import type { UseQueryResult } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react-native";
import { errorMessage } from "@/api/client";
import { Body, Button, Card, Checkbox, ErrorState, Loading, Notice, OfflineBanner, TextField, readable } from "@/components/ui";
import { ActionRefused, fieldErrorOf, useTeamAction, type ActionFields } from "@/lib/team";
import { statusLabel } from "@/lib/labels";
import { colors, fonts, gutter, hitSize, radius, space, type } from "@/theme";

export function messageOf(error: unknown): string {
  if (error instanceof ActionRefused) return error.message;
  return errorMessage(error);
}

/** One view's screen: loading, error with retry, pull to refresh, offline note. */
export function ViewScreen<T>({
  query,
  children,
  contentStyle,
}: {
  query: UseQueryResult<T>;
  children: (data: T) => ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  if (query.isPending) return <Loading />;
  if (query.isError && !query.data) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <OfflineBanner stale />
      <ScrollView
        contentContainerStyle={[{ padding: gutter, gap: space.lg, paddingBottom: space.xxl * 2 }, readable, contentStyle]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={colors.wine} />}
      >
        {query.isError ? <Notice tone="warning">{`Yenilenemedi: ${messageOf(query.error)} Gösterilen bilgi güncel olmayabilir.`}</Notice> : null}
        {children(query.data as T)}
      </ScrollView>
    </View>
  );
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ gap: space.sm }}>
      <View style={styles.sectionHead}>
        <Text style={type.title} accessibilityRole="header">
          {title}
        </Text>
        {right}
      </View>
      {children}
    </View>
  );
}

export function KeyValue({ label, value }: { label: string; value: ReactNode }) {
  return (
    <View style={styles.kv}>
      <Text style={styles.kvLabel}>{label}</Text>
      {typeof value === "string" || typeof value === "number" ? <Text style={styles.kvValue}>{value}</Text> : value}
    </View>
  );
}

export function StatusBadge({ status, label, tone }: { status?: string | null; label?: string; tone?: "neutral" | "good" | "warn" | "bad" }) {
  const color = { neutral: colors.rule, good: colors.success, warn: colors.warning, bad: colors.danger }[tone ?? toneOf(status)];
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <Text style={[styles.badgeText, { color }]}>{label ?? statusLabel(status)}</Text>
    </View>
  );
}

function toneOf(status: string | null | undefined): "neutral" | "good" | "warn" | "bad" {
  if (!status) return "neutral";
  if (/published|accepted|approved|active|clean|open|signed|sent/.test(status)) return "good";
  if (/revision|pending|submitted|review|upcoming|scheduled|processing/.test(status)) return "warn";
  if (/reject|withdrawn|failed|suspended|flagged|closed|declined|revoked/.test(status)) return "bad";
  return "neutral";
}

/** A tappable list row: title, a line under it, an optional badge, a chevron. */
export function Row({
  title,
  subtitle,
  meta,
  badge,
  onPress,
  right,
}: {
  title: string;
  subtitle?: string | null;
  meta?: string | null;
  badge?: ReactNode;
  onPress?: () => void;
  right?: ReactNode;
}) {
  const content = (
    <View style={styles.row}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={type.heading}>{title}</Text>
        {subtitle ? <Text style={type.small}>{subtitle}</Text> : null}
        {meta ? <Text style={type.meta}>{meta}</Text> : null}
        {badge ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs, marginTop: 2 }}>{badge}</View> : null}
      </View>
      {right}
      {onPress ? <ChevronRight color={colors.muted} size={20} /> : null}
    </View>
  );
  if (!onPress) return <Card style={{ padding: 0 }}>{content}</Card>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={({ pressed }) => [styles.rowCard, pressed && { opacity: 0.7 }]}>
      {content}
    </Pressable>
  );
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; count?: number }[];
  value: T | null;
  onChange: (next: T | null) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(active ? null : option.value)}
            hitSlop={6}
            style={[styles.chip, active && styles.chipActive]}
          >
            <Text style={[styles.chipText, active && { color: colors.onAccent }]}>
              {option.label}
              {option.count !== undefined ? ` · ${option.count}` : ""}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** A select as a vertical list of options; the chosen one is marked. */
export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (next: T) => void;
}) {
  return (
    <View style={{ gap: space.xs }}>
      <Text style={styles.kvLabel}>{label}</Text>
      <View style={styles.choiceBox}>
        {options.length === 0 ? <Body muted>Seçenek yok.</Body> : null}
        {options.map((option) => (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: option.value === value }}
            onPress={() => onChange(option.value)}
            style={styles.choice}
          >
            <View style={[styles.radio, option.value === value && styles.radioOn]} />
            <Text style={type.body}>{option.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export type FieldSpec =
  | { name: string; label: string; kind?: "text" | "multiline" | "number" | "date" | "datetime" | "email" | "password"; hint?: string; max?: number; required?: boolean }
  | { name: string; label: string; kind: "checkbox"; hint?: string }
  | { name: string; label: string; kind: "choice"; options: { value: string; label: string }[]; required?: boolean };

/**
 * A form that posts to one panel action. `hidden` fields travel with every
 * submit (ids, versions); the panel validates everything again.
 */
export function ActionForm({
  action,
  fields,
  hidden = {},
  initial = {},
  submitLabel = "Kaydet",
  confirm,
  danger,
  onDone,
  resetOnDone,
}: {
  action: string;
  fields: FieldSpec[];
  hidden?: ActionFields;
  initial?: Record<string, string | boolean | null | undefined>;
  submitLabel?: string;
  /** Asked before the submit: a step that publishes, removes or changes rights. */
  confirm?: string;
  danger?: boolean;
  onDone?: (result: Awaited<ReturnType<ReturnType<typeof useTeamAction>["run"]>>) => void;
  resetOnDone?: boolean;
}) {
  const { run, pending, error, message } = useTeamAction(action);
  const [values, setValues] = useState<Record<string, string | boolean>>(() =>
    Object.fromEntries(fields.map((field) => [field.name, initial[field.name] ?? (field.kind === "checkbox" ? false : "")])) as Record<string, string | boolean>,
  );
  const set = (name: string, value: string | boolean) => setValues((current) => ({ ...current, [name]: value }));
  const missing = fields.some((field) => "required" in field && field.required && String(values[field.name] ?? "").trim() === "");

  const submit = async () => {
    const result = await run({ ...hidden, ...values });
    if (result) {
      if (resetOnDone) setValues(Object.fromEntries(fields.map((field) => [field.name, field.kind === "checkbox" ? false : ""])));
      onDone?.(result);
    }
  };
  const press = () => {
    if (!confirm) return void submit();
    Alert.alert("Emin misiniz?", confirm, [
      { text: "Vazgeç", style: "cancel" },
      { text: submitLabel, style: danger ? "destructive" : "default", onPress: () => void submit() },
    ]);
  };

  return (
    <View style={{ gap: space.md }}>
      {fields.map((field) => {
        if (field.kind === "checkbox") {
          return <Checkbox key={field.name} label={field.label} checked={values[field.name] === true} onChange={(next) => set(field.name, next)} />;
        }
        if (field.kind === "choice") {
          return (
            <Choice
              key={field.name}
              label={field.label}
              options={field.options}
              value={(values[field.name] as string) || null}
              onChange={(next) => set(field.name, next)}
            />
          );
        }
        const kind = field.kind ?? "text";
        return (
          <TextField
            key={field.name}
            label={field.label}
            value={String(values[field.name] ?? "")}
            onChangeText={(text) => set(field.name, text)}
            multiline={kind === "multiline"}
            style={kind === "multiline" ? { minHeight: 120, textAlignVertical: "top" } : undefined}
            keyboardType={kind === "number" ? "number-pad" : kind === "email" ? "email-address" : "default"}
            autoCapitalize={kind === "email" || kind === "password" ? "none" : "sentences"}
            secure={kind === "password"}
            placeholder={kind === "date" ? "YYYY-AA-GG" : kind === "datetime" ? "YYYY-AA-GGTSS:DD" : undefined}
            hint={field.hint}
            counter={field.max ? { max: field.max } : undefined}
            error={fieldErrorOf(error, field.name)}
          />
        );
      })}
      <ActionFeedback error={error} message={message} />
      <Button label={submitLabel} variant={danger ? "danger" : "primary"} loading={pending} disabled={missing} onPress={press} />
    </View>
  );
}

export function ActionFeedback({ error, message }: { error: unknown; message: string | null }) {
  if (error) return <Notice tone="danger">{messageOf(error)}</Notice>;
  if (message) return <Notice tone="success">{message}</Notice>;
  return null;
}

/** One button that runs one action with fixed fields; asks first when `confirm` is set. */
export function ActionButton({
  action,
  fields,
  label,
  confirm,
  variant = "secondary",
  compact,
  onDone,
}: {
  action: string;
  fields: ActionFields;
  label: string;
  confirm?: string;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  compact?: boolean;
  onDone?: () => void;
}) {
  const { run, pending, error, message } = useTeamAction(action);
  const go = async () => {
    if (await run(fields)) onDone?.();
  };
  const press = () => {
    if (!confirm) return void go();
    Alert.alert("Emin misiniz?", confirm, [
      { text: "Vazgeç", style: "cancel" },
      { text: label, style: variant === "danger" ? "destructive" : "default", onPress: () => void go() },
    ]);
  };
  return (
    <View style={{ gap: space.xs }}>
      <Button label={label} variant={variant} compact={compact} loading={pending} onPress={press} />
      {error ? <Text style={styles.inlineError}>{messageOf(error)}</Text> : message && !onDone ? <Text style={styles.inlineOk}>{message}</Text> : null}
    </View>
  );
}

/** A collapsible block for a secondary form, so long screens stay readable. */
export function Expander({ title, children, initiallyOpen = false }: { title: string; children: ReactNode; initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <Card style={{ gap: space.md }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((current) => !current)} style={styles.expander}>
        <Text style={[type.heading, { flex: 1 }]}>{title}</Text>
        <Text style={type.meta}>{open ? "Kapat" : "Aç"}</Text>
      </Pressable>
      {open ? children : null}
    </Card>
  );
}

/** Long panel text (markdown) shown as it is written; editors review the source. */
export function TextBlock({ text, empty = "—" }: { text: string | null | undefined; empty?: string }) {
  return (
    <Card>
      <Text selectable style={type.body}>
        {text && text.trim() !== "" ? text : empty}
      </Text>
    </Card>
  );
}

export function formatDate(value: string | Date | null | undefined, withTime = false): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("tr-TR", {
    timeZone: "Europe/Istanbul",
    day: "numeric",
    month: "long",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

const styles = StyleSheet.create({
  sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  kv: { flexDirection: "row", justifyContent: "space-between", gap: space.md, paddingVertical: space.xs },
  kvLabel: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 18, color: colors.muted },
  kvValue: { ...type.body, flexShrink: 1, textAlign: "right" },
  badge: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 2, alignSelf: "flex-start" },
  badgeText: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, minHeight: hitSize },
  rowCard: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  chip: { minHeight: 32, paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line, justifyContent: "center", backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
  choiceBox: { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface },
  choice: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: hitSize, paddingHorizontal: space.md },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.line },
  radioOn: { borderColor: colors.accent, backgroundColor: colors.accent },
  inlineError: { ...type.small, color: colors.danger },
  inlineOk: { ...type.small, color: colors.success },
  expander: { flexDirection: "row", alignItems: "center", minHeight: hitSize - 12 },
});
