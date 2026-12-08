/**
 * The account's legal and duty switches: the KVKK notice, freezing one's own
 * duty (D-039), and the deletion request with its waiting period.
 */
import { Text } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { Stack } from "expo-router";
import { Body, Button, Card, Notice } from "@/components/ui";
import { ActionButton, ViewScreen, formatDate } from "@/components/kit";
import { useView } from "@/lib/team";
import { useSession } from "@/lib/session";
import { SITE_ORIGIN } from "@/lib/config";
import { space, type } from "@/theme";

type Account = {
  kvkk: { version: number; title: string; needsNotice: boolean } | null;
  profile: { role: string; writerStatus: string | null; editorStatus: string | null; deletionRequestedAt: string | null; kvkkConsentVersion: number | null };
};

export default function Privacy() {
  const query = useView<Account>("account");
  const { refreshTeam } = useSession();
  return (
    <>
      <Stack.Screen options={{ title: "Görev, KVKK ve silme" }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            <Card style={{ gap: space.sm }}>
              <Text style={type.heading}>KVKK aydınlatma metni</Text>
              <Body muted>{data.kvkk ? `${data.kvkk.title} · sürüm ${data.kvkk.version}` : "Yayımlanmış metin yok."}</Body>
              <Button label="Metni oku" variant="secondary" onPress={() => void WebBrowser.openBrowserAsync(`${SITE_ORIGIN}/kvkk`)} />
              {data.kvkk?.needsNotice ? (
                <ActionButton action="account.acknowledgeKvkkNotice" fields={{ version: String(data.kvkk.version) }} label="Okudum" variant="primary" />
              ) : null}
            </Card>
            {(data.profile.writerStatus === "active" || data.profile.editorStatus === "active") && data.profile.role !== "admin" ? (
              <Card style={{ gap: space.sm }}>
                <Text style={type.heading}>Görevimi dondur</Text>
                <Body muted>Paneliniz kapanır, kayıtlarınız korunur. Yeniden etkinleştirmek için bir yöneticiye başvurursunuz.</Body>
                <ActionButton action="account.selfFreezeDuty" fields={{}} label="Görevimi dondur" variant="danger" confirm="Göreviniz dondurulur ve ekip paneli kapanır." onDone={() => void refreshTeam()} />
              </Card>
            ) : null}
            <Card style={{ gap: space.sm }}>
              <Text style={type.heading}>Hesabı sil</Text>
              {data.profile.deletionRequestedAt ? (
                <>
                  <Notice tone="warning">{`Silme talebi: ${formatDate(data.profile.deletionRequestedAt, true)}. Bekleme süresi dolunca hesap silinir.`}</Notice>
                  <ActionButton action="account.cancelDeletion" fields={{}} label="Silme talebini iptal et" />
                </>
              ) : (
                <>
                  <Body muted>Talepten sonra bir bekleme süresi vardır; bu sürede iptal edebilirsiniz. Yayımlanmış yazıların sürüm geçmişi yasal saklama nedeniyle korunur.</Body>
                  <ActionButton action="account.requestDeletion" fields={{}} label="Silme talebi gönder" variant="danger" confirm="Hesabınız bekleme süresinin sonunda silinir." />
                </>
              )}
            </Card>
          </>
        )}
      </ViewScreen>
    </>
  );
}
