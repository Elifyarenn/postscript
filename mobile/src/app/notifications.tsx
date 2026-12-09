/**
 * The in-app inbox (E4); it works with or without push permission. Opening it
 * reads everything, as the web does — but only after the list has loaded, and
 * the badge is cleared only if the server confirms. A tap opens only routes
 * `appRouteFor` accepts; a stored address is never opened blindly.
 */
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Stack } from "expo-router";
import { useInfiniteQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { AtSign, Bell, BookOpen, Heart, MessageCircle, Settings, ShieldAlert, SquarePen, UserPlus } from "lucide-react-native";
import { api } from "@/api/client";
import type { NotificationItem, NotificationsPage } from "@/api/types";
import { Empty, ErrorState, IconButton, Loading, OfflineBanner } from "@/components/ui";
import { groupNotifications, matchesNotificationFilter, type NotificationFilter } from "@/components/community/cache";
import { go } from "@/components/community/hooks";
import { Segmented, SignInGate } from "@/components/community/widgets";
import { appRouteFor } from "@/lib/links";
import { useSession } from "@/lib/session";
import { fullDate, relativeTime } from "@/lib/time";
import { colors, fonts, space } from "@/theme";

const FILTERS: { value: NotificationFilter; label: string }[] = [
  { value: "all", label: "Tümü" },
  { value: "follow", label: "Takip" },
  { value: "reaction", label: "Beğeni" },
  { value: "reply", label: "Yorum" },
  { value: "mention", label: "Bahsetme" },
  { value: "post", label: "Gönderi" },
  { value: "magazine", label: "Dergi" },
];

export default function NotificationsScreen() {
  const { signedIn } = useSession();
  if (!signedIn) {
    return (
      <>
        <Stack.Screen options={{ title: "Bildirimler" }} />
        <SignInGate title="Bildirimler üyelere açık" body="Bildirimlerinizi görmek için giriş yapın." returnTo="/notifications" />
      </>
    );
  }
  return <Inbox />;
}

function Inbox() {
  const client = useQueryClient();
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const marked = useRef(false);
  const query = useInfiniteQuery({
    queryKey: ["notifications"],
    // Panel work lives in PostScript Team; this inbox leaves it out (D-411)
    queryFn: ({ pageParam }) => api<NotificationsPage>("/notifications", { query: { before: pageParam, app: "reader" } }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });

  const unread = query.data?.pages[0]?.unread ?? 0;
  useEffect(() => {
    if (!query.isSuccess || marked.current || unread === 0) return;
    marked.current = true;
    api("/notifications/read", { method: "POST", query: { app: "reader" } })
      .then(() => {
        // The rows on screen turn read at once, not only after the next refetch
        const readAt = new Date().toISOString();
        client.setQueryData<InfiniteData<NotificationsPage, string | null>>(["notifications"], (current) =>
          current
            ? {
                ...current,
                pages: current.pages.map((page) => ({
                  ...page,
                  unread: 0,
                  notifications: page.notifications.map((item) => (item.readAt ? item : { ...item, readAt })),
                })),
              }
            : current,
        );
        void client.invalidateQueries({ queryKey: ["notifications"] });
        void client.invalidateQueries({ queryKey: ["me"] });
      })
      .catch(() => {
        // Leave the badge as it is; the next visit tries again
        marked.current = false;
      });
  }, [query.isSuccess, unread, client]);

  const items = groupNotifications((query.data?.pages.flatMap((page) => page.notifications) ?? []).filter((item) => matchesNotificationFilter(item.kind, filter)));

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          title: "Bildirimler",
          headerRight: () => <IconButton label="Bildirim ayarları" icon={<Settings color={colors.onAccent} size={22} />} onPress={() => go("/settings/notifications")} />,
        }}
      />
      <OfflineBanner stale={!!query.data} />
      <Segmented value={filter} onChange={setFilter} options={FILTERS} />
      {query.isPending ? (
        <Loading />
      ) : query.isError && !query.data ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(group) => group.head.id}
          renderItem={({ item: group }) => <Row item={group.head} more={group.more} />}
          ListEmptyComponent={
            <Empty title={filter === "all" ? "Yeni bildirim yok" : "Bu türde bildirim yok"} body="Takip, beğeni, yanıt ve bahsetmeler burada görünür." />
          }
          ListFooterComponent={query.isFetchingNextPage ? <ActivityIndicator color={colors.wine} style={{ margin: space.lg }} /> : undefined}
          onEndReached={() => {
            if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
          }}
          onEndReachedThreshold={0.5}
          refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={colors.wine} />}
          contentContainerStyle={{ flexGrow: 1 }}
        />
      )}
    </View>
  );
}

function iconFor(kind: string) {
  const color = colors.rule;
  if (kind === "social.follow") return <UserPlus size={20} color={color} />;
  if (kind === "social.like" || kind === "social.repost") return <Heart size={20} color={color} />;
  if (kind === "social.reply" || kind === "social.comment") return <MessageCircle size={20} color={color} />;
  if (kind === "social.post") return <SquarePen size={20} color={color} />;
  if (kind.startsWith("magazine.")) return <BookOpen size={20} color={color} />;
  if (kind === "social.mention") return <AtSign size={20} color={color} />;
  if (kind.startsWith("moderation.")) return <ShieldAlert size={20} color={color} />;
  return <Bell size={20} color={color} />;
}

function Row({ item, more }: { item: NotificationItem; more: number }) {
  const route = appRouteFor(item.href);
  const unread = item.readAt === null;
  return (
    <Pressable
      disabled={!route}
      onPress={() => route && go(route)}
      accessibilityRole={route ? "button" : "text"}
      accessibilityLabel={`${unread ? "Yeni. " : ""}${item.title}${item.body ? `. ${item.body}` : ""}. ${fullDate(item.createdAt)}`}
      style={({ pressed }) => [styles.row, unread && styles.unread, pressed && { backgroundColor: colors.page }]}
    >
      <View style={styles.icon}>{iconFor(item.kind)}</View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.title, unread && { fontFamily: fonts.bodyBold }]}>{item.title}</Text>
        {item.body ? (
          <Text style={styles.body} numberOfLines={3}>
            {item.body}
          </Text>
        ) : null}
        <Text style={styles.time}>
          {relativeTime(item.createdAt)}
          {more > 0 ? ` · ve ${more} bildirim daha` : ""}
        </Text>
      </View>
      {unread ? <View style={styles.dot} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    minHeight: 64,
  },
  unread: { backgroundColor: colors.surface },
  icon: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.ink },
  time: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.wine, alignSelf: "center" },
});
