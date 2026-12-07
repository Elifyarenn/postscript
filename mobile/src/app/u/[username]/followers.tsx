import { useLocalSearchParams } from "expo-router";
import { MemberGraph } from "@/components/community/member-graph";

export default function FollowersScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  return <MemberGraph username={(username ?? "").toLowerCase()} kind="followers" />;
}
