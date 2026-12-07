/**
 * A community with its join/leave button (B3). The membership flips at once
 * in every cached copy and returns to the old state if the server refuses.
 */
import { useRef } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "@/api/client";
import type { Community } from "@/api/types";
import { Button } from "@/components/ui";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { colors, fonts, space } from "@/theme";
import { go } from "./hooks";

type Snapshot = [readonly unknown[], unknown][];

function flip(client: QueryClient, slug: string, isMember: boolean): Snapshot {
  const snapshot = client.getQueriesData({
    predicate: (query) => ["communities", "explore", "community"].includes(String(query.queryKey[0])),
  }) as Snapshot;
  const change = (community: Community): Community =>
    community.slug === slug && community.isMember !== isMember
      ? { ...community, isMember, memberCount: Math.max(0, community.memberCount + (isMember ? 1 : -1)) }
      : community;
  for (const [key, data] of snapshot) {
    if (!data || typeof data !== "object") continue;
    const value = data as { communities?: Community[]; community?: Community; pages?: { community: Community }[] };
    if (value.communities) client.setQueryData(key, { ...value, communities: value.communities.map(change) });
    if (value.pages) client.setQueryData(key, { ...value, pages: value.pages.map((page) => ({ ...page, community: change(page.community) })) });
  }
  return snapshot;
}

export function useMembership() {
  const client = useQueryClient();
  const requireAuth = useRequireAuth();
  const pending = useRef(new Set<string>());
  return async (community: Community) => {
    if (!requireAuth(`/community/${community.slug}`) || pending.current.has(community.slug)) return;
    pending.current.add(community.slug);
    const next = !community.isMember;
    const snapshot = flip(client, community.slug, next);
    try {
      await api(`/communities/${encodeURIComponent(community.slug)}/membership`, { method: next ? "POST" : "DELETE" });
      void client.invalidateQueries({ queryKey: ["feed"] });
    } catch (error) {
      for (const [key, data] of snapshot) client.setQueryData(key, data);
      Alert.alert(next ? "Katılamadınız" : "Ayrılamadınız", errorMessage(error));
    } finally {
      pending.current.delete(community.slug);
    }
  };
}

export function CommunityRow({ community }: { community: Community }) {
  const toggle = useMembership();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${community.name} topluluğu, ${community.memberCount} üye`}
      onPress={() => go(`/community/${community.slug}`)}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface }]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.name}>ps/{community.name}</Text>
        {community.description ? (
          <Text style={styles.description} numberOfLines={2}>
            {community.description}
          </Text>
        ) : null}
        <Text style={styles.meta}>{community.memberCount} üye</Text>
      </View>
      {!community.archived ? (
        <Button
          compact
          label={community.isMember ? "Ayrıl" : "Katıl"}
          variant={community.isMember ? "secondary" : "primary"}
          onPress={() => void toggle(community)}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  name: { fontFamily: fonts.display, fontSize: 18, color: colors.ink },
  description: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
});
