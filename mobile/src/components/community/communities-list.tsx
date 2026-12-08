/** The open communities, used on the Topluluk tab's second segment and its own screen. */
import { FlatList, RefreshControl } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import type { Community } from "@/api/types";
import { Empty, ErrorState, Loading } from "@/components/ui";
import { colors } from "@/theme";
import { CommunityRow } from "./community-row";

export function useCommunities(enabled = true) {
  return useQuery({
    queryKey: ["communities"],
    queryFn: () => api<{ communities: Community[] }>("/communities"),
    enabled,
  });
}

export function CommunitiesList() {
  const query = useCommunities();
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const open = query.data.communities.filter((community) => !community.archived);
  return (
    <FlatList
      data={open}
      keyExtractor={(community) => community.id}
      renderItem={({ item, index }) => <CommunityRow community={item} index={index} />}
      ListEmptyComponent={<Empty title="Henüz topluluk açılmadı" body="Yeni topluluklar açıldığında burada görünecek." />}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={colors.wine} />}
      contentContainerStyle={{ flexGrow: 1, paddingBottom: 96 }}
    />
  );
}
