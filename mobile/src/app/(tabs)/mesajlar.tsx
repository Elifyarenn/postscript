/**
 * Mesajlar (E1): conversations, newest first, with unread counts. A new
 * conversation starts from the member's mutual follows. Text only: no
 * attachments, calls or presence, as on the web.
 */
import { useLayoutEffect, useMemo, useState } from "react";
import { FlatList, Modal, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import { useIsFocused, useNavigation } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Search, SquarePen, X } from "lucide-react-native";
import { api } from "@/api/client";
import type { ConversationSummary } from "@/api/types";
import type { MembersResponse } from "@/api/community-types";
import { BellButton } from "@/components/header-actions";
import { Avatar, Body, Empty, ErrorState, IconButton, Loading, OfflineBanner, RoleBadge } from "@/components/ui";
import { go } from "@/components/community/hooks";
import { MemberRow, SignInGate } from "@/components/community/widgets";
import { useSession } from "@/lib/session";
import { fullDate, relativeTime } from "@/lib/time";
import { colors, control, fonts, gutter, radius, space, type } from "@/theme";

export default function MessagesTab() {
  const navigation = useNavigation();
  const { signedIn } = useSession();
  const [picker, setPicker] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () =>
        signedIn ? (
          <View style={{ flexDirection: "row" }}>
            <IconButton label="Yeni konuşma" icon={<SquarePen color={colors.paper} size={22} />} onPress={() => setPicker(true)} />
            <BellButton />
          </View>
        ) : null,
    });
  }, [navigation, signedIn]);

  if (!signedIn) {
    return <SignInGate title="Mesajlar üyelere açık" body="Üyelerle özel mesajlaşmak için giriş yapın." returnTo="/mesajlar" />;
  }
  return (
    <>
      <Conversations onNew={() => setPicker(true)} />
      <NewConversation visible={picker} onClose={() => setPicker(false)} />
    </>
  );
}

function Conversations({ onNew }: { onNew: () => void }) {
  const focused = useIsFocused();
  const [filter, setFilter] = useState("");
  const query = useQuery({
    queryKey: ["conversations"],
    queryFn: () => api<{ conversations: ConversationSummary[] }>("/conversations"),
    // A light refresh only while the list is on screen; there is no live socket
    refetchInterval: focused ? 20_000 : false,
  });

  // Filters the conversations already loaded, by the other member's name or the last message
  const all = query.data?.conversations;
  const shown = useMemo(() => {
    const needle = filter.trim().toLocaleLowerCase("tr");
    if (!all || !needle) return all ?? [];
    return all.filter(
      (item) =>
        (item.other.username ?? "").toLocaleLowerCase("tr").includes(needle) ||
        item.lastMessage.body.toLocaleLowerCase("tr").includes(needle),
    );
  }, [all, filter]);

  if (query.isPending) return <Loading />;
  if (query.isError) {
    return (
      <View style={{ flex: 1 }}>
        <OfflineBanner />
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <OfflineBanner stale />
      {query.data.conversations.length > 0 ? (
        <View style={styles.search}>
          <Search color={colors.muted} size={16} />
          <TextInput
            value={filter}
            onChangeText={setFilter}
            placeholder="Konuşmalarda ara"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Konuşmalarda ara"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            style={styles.searchInput}
            maxLength={60}
          />
          {filter ? <IconButton label="Aramayı temizle" icon={<X color={colors.muted} size={16} />} onPress={() => setFilter("")} /> : null}
        </View>
      ) : null}
      <FlatList
        data={shown}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        keyExtractor={(item) => item.conversationId}
        renderItem={({ item }) => <ConversationRow item={item} />}
        ListEmptyComponent={
          filter.trim() ? (
            <Empty title="Sonuç yok" body="Bu aramayla eşleşen bir konuşma bulunamadı." />
          ) : (
          <Empty title="Henüz mesajınız yok" body="Karşılıklı takipleştiğiniz üyelerle konuşma başlatabilirsiniz." action={{ label: "Yeni konuşma", onPress: onNew }} />
          )
        }
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={colors.wine} />}
        contentContainerStyle={{ flexGrow: 1 }}
      />
    </View>
  );
}

function ConversationRow({ item }: { item: ConversationSummary }) {
  const name = item.other.username;
  const unread = item.unread > 0;
  return (
    <Pressable
      disabled={!name}
      onPress={() => name && go(`/messages/${name}`)}
      accessibilityRole="button"
      accessibilityLabel={`${name ? `@${name}` : "Silinmiş hesap"} ile konuşma${unread ? `, ${item.unread} okunmamış` : ""}`}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface }]}
    >
      <Avatar username={name} url={item.other.avatarUrl} size={44} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={styles.head}>
          <Text style={[styles.name, unread && { fontFamily: fonts.bodyBold }]} numberOfLines={1}>
            {name ? `@${name}` : "Silinmiş hesap"}
          </Text>
          <RoleBadge role={item.other.role} isMainEditor={item.other.isMainEditor} />
          <Text style={styles.time} accessibilityLabel={fullDate(item.lastMessage.createdAt)}>
            {relativeTime(item.lastMessage.createdAt)}
          </Text>
        </View>
        <Text numberOfLines={1} style={[styles.preview, unread && styles.previewUnread]}>
          {item.lastMessage.isOwn ? "Siz: " : ""}
          {item.lastMessage.body}
        </Text>
      </View>
      {unread ? (
        <View style={styles.unread}>
          <Text style={styles.unreadText}>{item.unread > 99 ? "99+" : item.unread}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function NewConversation({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const query = useQuery({
    queryKey: ["mutual"],
    queryFn: () => api<MembersResponse>("/members/mutual"),
    enabled: visible,
  });
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.paper }}>
        <View style={styles.sheetHead}>
          <Text style={type.title}>Yeni konuşma</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Kapat" onPress={onClose} style={styles.close}>
            <Text style={styles.closeText}>Kapat</Text>
          </Pressable>
        </View>
        <Body muted style={{ paddingHorizontal: gutter, paddingBottom: space.sm }}>
          Karşılıklı takipleştiğiniz üyeler. Diğer üyelere profillerinden yazabilirsiniz; mesaj ayarlarına göre gönderim kapalı olabilir.
        </Body>
        {query.isPending ? (
          <Loading />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <FlatList
            data={query.data.members}
            keyExtractor={(member) => member.username}
            renderItem={({ item }) => (
              <MemberRow
                member={item}
                onPress={() => {
                  onClose();
                  go(`/messages/${item.username}`);
                }}
              />
            )}
            ListEmptyComponent={<Empty title="Karşılıklı takip yok" body="Birbirinizi takip ettiğinizde üyeler burada görünür." />}
          />
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    marginHorizontal: gutter,
    marginVertical: space.sm,
    paddingLeft: space.md,
    minHeight: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  searchInput: { flex: 1, ...type.body, fontSize: 14, paddingVertical: 6 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: gutter,
    paddingVertical: space.sm + 2,
    minHeight: 64,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  head: { flexDirection: "row", alignItems: "center", gap: 6 },
  name: { ...type.name, fontSize: 15, flexShrink: 1 },
  time: { marginLeft: "auto", ...type.meta },
  preview: { ...type.small, fontSize: 14 },
  previewUnread: { color: colors.ink, fontFamily: fonts.bodySemi },
  unread: { minWidth: 20, height: 20, borderRadius: 10, backgroundColor: colors.wine, alignItems: "center", justifyContent: "center", paddingHorizontal: 5 },
  unreadText: { color: colors.onAccent, fontFamily: fonts.bodySemi, fontSize: 11 },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: gutter, paddingVertical: space.md },
  close: { minHeight: control.height, minWidth: control.height, justifyContent: "center", alignItems: "flex-end" },
  closeText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.accent },
});
