/** A member profile (D1); the screen itself is MemberProfile, shared with the Profil tab. */
import { Stack, useLocalSearchParams } from "expo-router";
import { MemberProfile } from "@/components/community/member-profile";
import { SignInGate } from "@/components/community/widgets";
import { useSession } from "@/lib/session";

export default function ProfileScreen() {
  const { username: raw } = useLocalSearchParams<{ username: string }>();
  const username = (raw ?? "").toLowerCase();
  const { signedIn } = useSession();

  if (!signedIn) {
    return (
      <>
        <Stack.Screen options={{ title: `@${username}` }} />
        <SignInGate title="Üye profilleri üyelere açık" body="Bu profili görmek için giriş yapın." returnTo={`/u/${username}`} />
      </>
    );
  }
  return <MemberProfile username={username} />;
}
