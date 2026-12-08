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
import { Image } from "expo-image";
import { categoryArt } from "@/lib/category-art";
import { colors, fonts, gutter, radius, space, type } from "@/theme";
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

/** `index` is the row's place in its list; it picks a picture for a name the site's words do not match. */
export function CommunityRow({ community, index = 0 }: { community: Community; index?: number }) {
  const toggle = useMembership();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${community.name} topluluğu, ${community.memberCount} üye`}
      onPress={() => go(`/community/${community.slug}`)}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface }]}
    >
      <Image source={categoryArt(community.name, index)} style={styles.art} contentFit="cover" accessible={false} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.name} numberOfLines={1}>
          ps/{community.name}
        </Text>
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
    paddingHorizontal: gutter,
    paddingVertical: space.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  art: { width: 52, height: 52, borderRadius: radius.md, backgroundColor: colors.page },
  name: { fontFamily: fonts.display, fontSize: 16, lineHeight: 21, color: colors.ink },
  description: { ...type.small, color: colors.ink },
  meta: { ...type.meta },
});
