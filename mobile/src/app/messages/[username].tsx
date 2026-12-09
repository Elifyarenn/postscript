/**
 * A private conversation (E2). There is no live socket: the screen polls
 * every few seconds while it is on screen and stops when it is not. The list
 * runs oldest to newest and follows the bottom only while the reader is
 * there, so a reader scrolled back through history is not dragged. It is not
 * an `inverted` list: on Android that flips text, the empty state with it (D-412). Sending locks the button;
 * a failed message stays with a retry. Whether sending is allowed (DM policy,
 * blocks, bans, age) is the server's call, shown as it gives it.
 */
import { useState, useRef } from "react";
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Stack, router, useIsFocused, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { Check, CheckCheck, MoreHorizontal, Send } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, errorMessage } from "@/api/client";
import type { ConversationMessage, ConversationView } from "@/api/types";
import { MAX_DIRECT_MESSAGE_LENGTH } from "@/api/community-types";
import { Avatar, ErrorState, IconButton, Loading, Notice, OfflineBanner } from "@/components/ui";
import { charactersLeft, chatRows } from "@/components/community/cache";
import { go, useDraft } from "@/components/community/hooks";
import { ActionSheet, SignInGate, type SheetAction } from "@/components/community/widgets";
import { useSession } from "@/lib/session";
import { dayDate, fullDate } from "@/lib/time";
import { colors, fonts, radius, space } from "@/theme";

type LocalMessage = ConversationMessage & { pending?: boolean; failed?: boolean };

const TIME = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit" });

export default function ConversationScreen() {
  const { username: raw } = useLocalSearchParams<{ username: string }>();
  const username = (raw ?? "").toLowerCase();
  const { signedIn } = useSession();
  if (!signedIn) {
    return (
      <>
        <Stack.Screen options={{ title: `${username}` }} />
        <SignInGate title="Mesajlar üyelere açık" body="Bu konuşmayı görmek için giriş yapın." returnTo={`/messages/${username}`} />
      </>
    );
  }
  return <Conversation username={username} />;
}

function Conversation({ username }: { username: string }) {
  const focused = useIsFocused();
  const client = useQueryClient();
  const insets = useSafeAreaInsets();
  const draft = useDraft(`dm.${username}`);
  const [local, setLocal] = useState<LocalMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [menu, setMenu] = useState(false);
  const [selected, setSelected] = useState<ConversationMessage | null>(null);

  const query = useQuery({
    queryKey: ["conversation", username],
    queryFn: async () => {
      const result = await api<{ conversation: ConversationView }>(`/conversations/${encodeURIComponent(username)}`);
      // Opening marks it read on the server; the list and the tab badge follow
      void client.invalidateQueries({ queryKey: ["conversations"] });
      void client.invalidateQueries({ queryKey: ["me"] });
      return result.conversation;
    },
    refetchInterval: focused ? 5_000 : false,
  });

  // Local ids for unsent messages; a counter keeps them unique without a clock
  const localSeq = useRef(0);
  const listRef = useRef<FlatList<ReturnType<typeof chatRows>[number]>>(null);
  // Starts at the bottom, where the newest message is
  const atBottom = useRef(true);

  if (query.isPending) return <Loading />;
  if (query.isError) {
    return (
      <>
        <Stack.Screen options={{ title: `${username}` }} />
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </>
    );
  }
  const view = query.data;

  async function send(text: string, retryId?: string) {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    const tempId = retryId ?? `local-${++localSeq.current}`;
    const temp: LocalMessage = { id: tempId, body, createdAt: new Date().toISOString(), isOwn: true, readByOther: false, pending: true };
    setLocal((current) => [...current.filter((message) => message.id !== tempId), temp]);
    if (!retryId) draft.clear();
    try {
      await api(`/conversations/${encodeURIComponent(username)}`, { method: "POST", body: { body } });
      await query.refetch();
      setLocal((current) => current.filter((message) => message.id !== tempId));
      void client.invalidateQueries({ queryKey: ["conversations"] });
    } catch (error) {
      setLocal((current) => current.map((message) => (message.id === tempId ? { ...message, pending: false, failed: true } : message)));
      Alert.alert("Mesaj gönderilemedi", errorMessage(error));
    } finally {
      setSending(false);
    }
  }

  async function setBlocked(on: boolean) {
    try {
      await api(`/members/${encodeURIComponent(username)}/block`, { method: on ? "POST" : "DELETE" });
      void query.refetch();
      void client.invalidateQueries({ queryKey: ["profile", username] });
      void client.invalidateQueries({ queryKey: ["conversations"] });
    } catch (error) {
      Alert.alert("İşlem tamamlanamadı", errorMessage(error));
    }
  }

  const menuActions: SheetAction[] = [
    { label: "Profili gör", onPress: () => go(`/u/${username}`) },
    view.iBlocked
      ? { label: "Engeli kaldır", onPress: () => void setBlocked(false) }
      : {
          label: "Engelle",
          destructive: true,
          onPress: () =>
            Alert.alert(`${username} engellensin mi?`, "Birbirinize mesaj gönderemezsiniz.", [
              { text: "Vazgeç", style: "cancel" },
              { text: "Engelle", style: "destructive", onPress: () => void setBlocked(true) },
            ]),
        },
  ];
  if (view.conversationId) {
    menuActions.push({
      label: "Konuşmayı sil",
      destructive: true,
      onPress: () =>
        Alert.alert("Konuşma silinsin mi?", "Geçmiş yalnızca sizin için gizlenir; karşı taraf kendi kopyasını görmeye devam eder.", [
          { text: "Vazgeç", style: "cancel" },
          {
            text: "Sil",
            style: "destructive",
            onPress: async () => {
              try {
                await api(`/conversations/${encodeURIComponent(username)}`, { method: "DELETE" });
                void client.invalidateQueries({ queryKey: ["conversations"] });
                router.back();
              } catch (error) {
                Alert.alert("Silinemedi", errorMessage(error));
              }
            },
          },
        ]),
    });
  }

  const messageActions: SheetAction[] = selected
    ? [
        { label: "Metni kopyala", onPress: () => void Clipboard.setStringAsync(selected.body) },
        ...(!selected.isOwn && !selected.id.startsWith("local-")
          ? [{ label: "Mesajı bildir", destructive: true, onPress: () => go(`/report?target=direct_message&id=${selected.id}`) }]
          : []),
      ]
    : [];

  const serverIds = new Set(view.messages.map((message) => message.id));
  const rows = chatRows(
    [...view.messages, ...local.filter((message) => !serverIds.has(message.id))],
    (iso) => dayDate(iso),
  );
  // chatRows lists newest first; the screen reads top to bottom
  const chronological = [...rows].reverse();
  const left = charactersLeft(draft.text, MAX_DIRECT_MESSAGE_LENGTH);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.paper }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}>
      <Stack.Screen
        options={{
          headerTitle: () => (
            <Pressable onPress={() => go(`/u/${username}`)} accessibilityRole="link" accessibilityLabel={`${username} profili`} style={styles.title}>
              <Avatar username={view.other.username} url={view.other.avatarUrl} size={30} />
              <Text style={styles.titleText} numberOfLines={1}>
                {view.other.username}
              </Text>
            </Pressable>
          ),
          headerRight: () => <IconButton label="Konuşma işlemleri" icon={<MoreHorizontal color={colors.onAccent} size={22} />} onPress={() => setMenu(true)} />,
        }}
      />
      <OfflineBanner stale />
      <FlatList
        ref={listRef}
        data={chronological}
        keyExtractor={(row) => row.key}
        contentContainerStyle={{ padding: space.md, gap: space.xs, flexGrow: 1, justifyContent: "flex-end" }}
        onScroll={(event) => {
          const { contentOffset, layoutMeasurement, contentSize } = event.nativeEvent;
          atBottom.current = contentOffset.y + layoutMeasurement.height >= contentSize.height - 80;
        }}
        scrollEventThrottle={100}
        onContentSizeChange={() => {
          if (atBottom.current) listRef.current?.scrollToEnd({ animated: false });
        }}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>{view.other.username} ile henüz mesajınız yok.</Text>
          </View>
        }
        renderItem={({ item }) =>
          item.type === "day" ? (
            <Text style={styles.day}>{item.label}</Text>
          ) : (
            <Bubble
              message={item.message}
              pending={item.pending}
              failed={item.failed}
              onLongPress={() => setSelected(item.message)}
              onRetry={() => void send(item.message.body, item.message.id)}
            />
          )
        }
      />
      {view.canSend ? (
        <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, space.sm) }]}>
          <View style={{ flex: 1 }}>
            <TextInput
              accessibilityLabel="Mesajınız"
              value={draft.text}
              onChangeText={draft.setText}
              placeholder="Mesaj yazın…"
              placeholderTextColor={colors.muted}
              multiline
              style={styles.input}
            />
            {left < 200 ? (
              <Text style={[styles.counter, left < 0 && { color: colors.danger }]}>{left < 0 ? `${-left} karakter fazla` : `${left} karakter kaldı`}</Text>
            ) : null}
          </View>
          <IconButton
            label="Gönder"
            disabled={sending || !draft.text.trim() || left < 0}
            icon={<Send color={colors.accent} size={24} />}
            onPress={() => void send(draft.text)}
          />
        </View>
      ) : (
        <View style={{ padding: space.md, paddingBottom: Math.max(insets.bottom, space.md) }}>
          <Notice tone="info">{view.problem ?? "Bu üyeye şu an mesaj gönderemezsiniz."}</Notice>
        </View>
      )}
      <ActionSheet visible={menu} onClose={() => setMenu(false)} actions={menuActions} />
      <ActionSheet visible={selected !== null} onClose={() => setSelected(null)} actions={messageActions} />
    </KeyboardAvoidingView>
  );
}

function Bubble({
  message,
  pending,
  failed,
  onLongPress,
  onRetry,
}: {
  message: ConversationMessage;
  pending?: boolean;
  failed?: boolean;
  onLongPress: () => void;
  onRetry: () => void;
}) {
  const own = message.isOwn;
  const status = failed ? "Gönderilemedi" : pending ? "Gönderiliyor" : own ? (message.readByOther ? "Okundu" : "Gönderildi") : "";
  return (
    <Pressable
      onLongPress={onLongPress}
      onPress={failed ? onRetry : undefined}
      accessibilityLabel={`${own ? "Siz" : "Karşı taraf"}: ${message.body}. ${fullDate(message.createdAt)}. ${status}`}
      accessibilityHint={failed ? "Tekrar göndermek için dokunun" : "Seçenekler için basılı tutun"}
      style={[styles.bubble, own ? styles.own : styles.theirs, failed && { borderColor: colors.danger, borderWidth: 1 }]}
    >
      <Text style={[styles.bubbleText, own && { color: colors.onAccent }]} selectable>
        {message.body}
      </Text>
      <View style={styles.meta}>
        <Text style={[styles.metaText, own && { color: "#E6DCD2" }]}>{failed ? "Gönderilemedi · tekrar dene" : TIME.format(new Date(message.createdAt))}</Text>
        {own && !failed ? (
          pending ? null : message.readByOther ? (
            <CheckCheck size={14} color="#E6DCD2" />
          ) : (
            <Check size={14} color="#E6DCD2" />
          )
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 44, maxWidth: 220 },
  titleText: { color: colors.onAccent, fontFamily: fonts.bodySemi, fontSize: 16 },
  day: { alignSelf: "center", fontFamily: fonts.body, fontSize: 12, color: colors.muted, marginVertical: space.sm },
  bubble: { maxWidth: "80%", paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.lg, gap: 2 },
  own: { alignSelf: "flex-end", backgroundColor: colors.accent, borderBottomRightRadius: radius.sm },
  theirs: { alignSelf: "flex-start", backgroundColor: colors.surface, borderBottomLeftRadius: radius.sm },
  bubbleText: { fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: colors.ink },
  meta: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-end" },
  metaText: { fontFamily: fonts.body, fontSize: 11, color: colors.muted },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    backgroundColor: colors.paper,
  },
  input: {
    minHeight: 44,
    maxHeight: 140,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    paddingHorizontal: space.md,
    paddingTop: 11,
    paddingBottom: 11,
  },
  counter: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, marginTop: 2, marginLeft: space.sm },
  emptyWrap: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl },
  emptyText: { fontFamily: fonts.body, fontSize: 15, color: colors.muted, textAlign: "center" },
});
