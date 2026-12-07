import { useLocalSearchParams } from "expo-router";
import { MemberGraph } from "@/components/community/member-graph";

export default function FollowingScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  return <MemberGraph username={(username ?? "").toLowerCase()} kind="following" />;
}
