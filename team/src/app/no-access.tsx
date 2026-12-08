/** A signed-in account the server gives no team door: a reader, a frozen duty, a banned account. */
import { router } from "expo-router";
import { Body, Button, Notice, Page, Title } from "@/components/ui";
import { useSession } from "@/lib/session";

export default function NoAccess() {
  const { team, signOut, refreshTeam } = useSession();
  const frozen = team?.me.writerStatus === "suspended" || team?.me.editorStatus === "suspended";
  return (
    <Page>
      <Title>Ekip paneline erişiminiz yok</Title>
      <Body>
        PostScript Team yalnızca yazarlık, tasarımcılık, editörlük veya yöneticilik görevi olan hesaplar içindir. Dergiyi okumak ve topluluk için PostScript uygulamasını kullanın.
      </Body>
      {frozen ? <Notice tone="warning">Göreviniz dondurulmuş. Yeniden etkinleştirmek için bir yöneticiye başvurun.</Notice> : null}
      <Button label="Yeniden dene" variant="secondary" onPress={() => void refreshTeam()} />
      <Button label="Hesap ayarları" variant="ghost" onPress={() => router.push("/account/profile")} />
      <Button label="Çıkış yap" onPress={() => void signOut()} />
    </Page>
  );
}
