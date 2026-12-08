/**
 * Profile and contact (panel /account): every field goes back with the form,
 * because the panel treats a missing optional field as cleared.
 */
import { Stack } from "expo-router";
import { ActionForm, ViewScreen } from "@/components/kit";
import { useView } from "@/lib/team";
import { useSession } from "@/lib/session";

type Account = {
  profile: { displayName: string; penName: string | null; phone: string | null; birthDate: string | null; bio: string | null; socialLinks: Record<string, string> };
};

export default function Profile() {
  const query = useView<Account>("account");
  const { refreshTeam } = useSession();
  return (
    <>
      <Stack.Screen options={{ title: "Profil ve iletişim" }} />
      <ViewScreen query={query}>
        {({ profile }) => (
          <ActionForm
            action="account.updateProfile"
            initial={{
              displayName: profile.displayName,
              penName: profile.penName,
              phone: profile.phone,
              birthDate: profile.birthDate,
              bio: profile.bio,
              social_x: profile.socialLinks.x,
              social_instagram: profile.socialLinks.instagram,
              social_tiktok: profile.socialLinks.tiktok,
              social_substack: profile.socialLinks.substack,
            }}
            fields={[
              { name: "displayName", label: "Ad soyad", required: true },
              { name: "penName", label: "Mahlas", hint: "Yazılarınız bu adla yayımlanır." },
              { name: "phone", label: "Telefon", hint: "Ekip içi iletişim için; herkese açık değildir." },
              { name: "birthDate", label: "Doğum tarihi", kind: "date" },
              { name: "bio", label: "Kısa tanıtım", kind: "multiline", max: 2000 },
              { name: "social_x", label: "X" },
              { name: "social_instagram", label: "Instagram" },
              { name: "social_tiktok", label: "TikTok" },
              { name: "social_substack", label: "Substack" },
            ]}
            onDone={() => void refreshTeam()}
          />
        )}
      </ViewScreen>
    </>
  );
}
