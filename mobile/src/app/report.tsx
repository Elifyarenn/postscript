/**
 * Report a post, comment, message, anonymous message or member (F1). The target comes
 * from the route but the server checks it again; a repeat report is
 * recognised and said so. The reported item is not hidden here — the
 * moderator's decision does that.
 */
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { api, errorMessage } from "@/api/client";
import { MAX_REPORT_REASON, REPORT_CATEGORIES, REPORT_TARGET_LABELS, type ReportCategory, type ReportResult } from "@/api/community-types";
import { Body, Button, Caps, Notice, Page, TextField } from "@/components/ui";
import { SignInGate } from "@/components/community/widgets";
import { useSession } from "@/lib/session";
import { colors, fonts, hitSize, radius, space } from "@/theme";

const TARGETS = ["post", "comment", "direct_message", "anon_message", "member"] as const;
const HANDLE = /^[a-z0-9_.]{1,40}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export default function ReportScreen() {
  const params = useLocalSearchParams<{ target?: string; id?: string; username?: string }>();
  const { signedIn } = useSession();
  const target = TARGETS.find((value) => value === params.target) ?? null;
  const id = params.id && UUID.test(params.id) ? params.id : null;
  // Members are reported by handle: profiles reach the app without ids
  const username = target === "member" && params.username && HANDLE.test(params.username) ? params.username : null;
  const [category, setCategory] = useState<ReportCategory | null>(null);
  const [reason, setReason] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReportResult | null>(null);

  if (!signedIn) {
    return <SignInGate title="Bildirmek için giriş yapın" body="İçerik bildirimi üyelere açıktır." returnTo="/" />;
  }
  if (!target || (!id && !username)) {
    return (
      <Page>
        <Notice tone="danger">Bildirilecek içerik bulunamadı.</Notice>
        <Button label="Kapat" variant="secondary" onPress={() => router.back()} />
      </Page>
    );
  }

  async function submit() {
    if (!category || sending) return;
    setSending(true);
    setError(null);
    try {
      setResult(await api<ReportResult>("/reports", { method: "POST", body: { targetType: target, ...(username ? { targetUsername: username } : { targetId: id }), category, reason: reason.trim() || null } }));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSending(false);
    }
  }

  if (result) {
    return (
      <Page>
        <Stack.Screen options={{ title: "Bildir" }} />
        <Notice tone={result.duplicate ? "info" : "success"} title={result.duplicate ? "Zaten bildirdiniz" : "Teşekkürler"}>
          {result.message}
        </Notice>
        <Button label="Kapat" onPress={() => router.back()} />
      </Page>
    );
  }

  return (
    <Page>
      <Stack.Screen options={{ title: `${REPORT_TARGET_LABELS[target]} bildir` }} />
      <Body muted>Bildirimler yöneticilere iletilir ve en geç 24 saat içinde incelenir. Kimliğiniz bildirilen kişiyle paylaşılmaz.</Body>
      <Caps>Bildirim türü</Caps>
      <View accessibilityRole="radiogroup" style={{ gap: space.xs }}>
        {REPORT_CATEGORIES.map((option) => {
          const active = category === option.value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={option.label}
              onPress={() => setCategory(option.value)}
              style={[styles.option, active && styles.optionActive]}
            >
              <View style={[styles.radio, active && { borderColor: colors.accent }]}>{active ? <View style={styles.radioDot} /> : null}</View>
              <Text style={styles.optionText}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <TextField
        label="Açıklama (isteğe bağlı)"
        value={reason}
        onChangeText={setReason}
        multiline
        maxLength={MAX_REPORT_REASON}
        counter={{ max: MAX_REPORT_REASON }}
        style={{ minHeight: 100, textAlignVertical: "top" }}
      />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button label="Bildir" onPress={() => void submit()} loading={sending} disabled={!category} />
    </Page>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: hitSize, paddingHorizontal: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line },
  optionActive: { borderColor: colors.accent, backgroundColor: colors.surface },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent },
  optionText: { fontFamily: fonts.body, fontSize: 15, color: colors.ink, flex: 1 },
});
