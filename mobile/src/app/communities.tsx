/** All open communities on their own screen (B3), reached from Keşfet and deep links. */
import { Stack } from "expo-router";
import { CommunitiesList } from "@/components/community/communities-list";
import { SignInGate } from "@/components/community/widgets";
import { useSession } from "@/lib/session";

export default function CommunitiesScreen() {
  const { signedIn } = useSession();
  return (
    <>
      <Stack.Screen options={{ title: "Topluluklar" }} />
      {signedIn ? (
        <CommunitiesList />
      ) : (
        <SignInGate title="Topluluklar üyelere açık" body="Topluluklara katılmak ve gönderileri görmek için giriş yapın." returnTo="/communities" />
      )}
    </>
  );
}
