/**
 * The Team inbox: only the kinds that belong to the team (D-409), newest
 * first, in pages. A row opens its Team screen; a link that has no screen
 * here stays in the inbox.
 */
import { FlatList, Pressable, Text, View } from "react-native";
import { Stack, router } from "expo-router";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { Button, Empty, ErrorState, Loading, readable } from "@/components/ui";
import { formatDate } from "@/components/kit";
import { appRouteFor } from "@/lib/links";
import { useSession } from "@/lib/session";
import { colors, gutter, space, type } from "@/theme";

type Item = { id: string; kind: string; title: string; body: string | null; href: string | null; readAt: string | null; createdAt: string };
type PageData = { notifications: Item[]; unread: number; nextCursor: string | null };

export default function Inbox() {
  const queryClient = useQueryClient();
  const { refreshTeam } = useSession();
  const query = useInfiniteQuery({
    queryKey: ["team-inbox"],
    queryFn: ({ pageParam }) => api<PageData>("/notifications", { query: { app: "team", before: pageParam } }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
  const readAll = useMutation({
    mutationFn: () => api("/notifications/read", { method: "POST", query: { app: "team" } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["team-inbox"] });
      await refreshTeam();
    },
  });
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const items = query.data.pages.flatMap((page) => page.notifications);
  return (
    <>
      <Stack.Screen options={{ title: "Bildirimler" }} />
      <FlatList
        style={{ backgroundColor: colors.paper }}
        contentContainerStyle={[{ padding: gutter, gap: space.sm }, readable]}
        data={items}
        keyExtractor={(item) => item.id}
        onRefresh={() => void query.refetch()}
        refreshing={query.isRefetching}
        onEndReached={() => query.hasNextPage && void query.fetchNextPage()}
        ListHeaderComponent={items.some((item) => !item.readAt) ? <Button label="Tümünü okundu işaretle" variant="ghost" loading={readAll.isPending} onPress={() => readAll.mutate()} /> : undefined}
        ListEmptyComponent={<Empty title="Bildirim yok" body="Ekip işleriyle ilgili bildirimler burada görünür." />}
        renderItem={({ item }) => {
          const route = appRouteFor(item.href);
          return (
            <Pressable
              accessibilityRole="button"
              onPress={() => route && router.push(route as never)}
              style={{ backgroundColor: item.readAt ? colors.surface : colors.page, borderRadius: 8, padding: space.md, gap: 2, borderLeftWidth: item.readAt ? 0 : 3, borderLeftColor: colors.wine }}
            >
              <Text style={type.heading}>{item.title}</Text>
              {item.body ? <Text style={type.small}>{item.body}</Text> : null}
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={type.meta}>{formatDate(item.createdAt, true)}</Text>
                {route ? <Text style={[type.meta, { color: colors.wine }]}>Aç</Text> : null}
              </View>
            </Pressable>
          );
        }}
      />
    </>
  );
}
