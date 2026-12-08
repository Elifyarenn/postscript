/**
 * Tüm işler: every module this account may open, grouped by duty. The list
 * follows the server's capabilities; a door it would refuse is not shown.
 */
import { router, Stack } from "expo-router";
import { Page } from "@/components/ui";
import { Row, Section } from "@/components/kit";
import { useTeam } from "@/lib/session";

export default function Menu() {
  const team = useTeam();
  const go = (path: string) => () => router.push(path as never);
  return (
    <>
      <Stack.Screen options={{ title: "Tüm işler" }} />
      <Page>
        {team.panels.writer && (team.me.writerStatus || team.panels.admin) ? (
          <Section title="Yazarlık">
            {team.can.proposeTopics ? <Row title="Sayılar ve konular" onPress={go("/writer/topics")} /> : null}
            <Row title="Yazılarım" onPress={go("/writer/articles")} />
            <Row title="Yeni yazı" onPress={go("/writer/new-article")} />
            {team.can.signsContract ? <Row title="Sözleşme ve belgeler" onPress={go("/writer/agreement")} /> : null}
          </Section>
        ) : null}
        {team.panels.illustrator ? (
          <Section title="Tasarımcılık">
            <Row title="Tasarımcı sözleşmesi" onPress={go("/cizer")} />
            <Row title="Çizimlerim" onPress={go("/cizer/drawings")} />
          </Section>
        ) : null}
        {team.panels.editor ? (
          <Section title="Editörlük">
            <Row title="Yazılar" subtitle="İnceleme kuyrukları, filtreler" onPress={go("/editor/articles")} />
            {team.can.reviewTopics ? <Row title="Konu önerileri" onPress={go("/editor/topics")} /> : null}
            <Row title="Medya" onPress={go("/editor/media")} />
            {team.can.contactTeam ? <Row title="Ekip iletişimi" onPress={go("/editor/team")} /> : null}
            {team.can.manageTemporaryAreas ? <Row title="Geçici alanlar" onPress={go("/editor/temporary-areas")} /> : null}
            {team.can.manageMailQueue ? <Row title="E-posta kuyruğu" onPress={go("/editor/mail")} /> : null}
          </Section>
        ) : null}
        {team.panels.admin ? (
          <Section title="Yönetim">
            <Row title="Kullanıcılar" onPress={go("/admin/users")} />
            <Row title="Yazar başvuruları" onPress={go("/admin/applications")} />
            <Row title="Sayılar" subtitle="Planlama, sayfalar, testler, yayın" onPress={go("/admin/issues")} />
            <Row title="Duyurular" onPress={go("/admin/announcements")} />
            <Row title="Yazı alanları" onPress={go("/admin/categories")} />
            <Row title="Çizimler" onPress={go("/admin/illustrations")} />
            <Row title="Sözleşmeler ve belgeler" onPress={go("/admin/agreements")} />
            <Row title="İmza bekleyen belgeler" onPress={go("/admin/awaiting-uploads")} />
            <Row title="Topluluk ve bildirimler" onPress={go("/admin/community")} />
            <Row title="İstatistikler" subtitle="Sayı görüntülenmeleri, oyun" onPress={go("/admin/stats")} />
            <Row title="Denetim kaydı" onPress={go("/admin/audit")} />
            <Row title="Site ayarları ve KVKK" onPress={go("/admin/settings")} />
          </Section>
        ) : null}
        <Section title="Hesap">
          <Row title="Bildirimler" onPress={go("/notifications")} />
          <Row title="Kullanım rehberi" onPress={go("/guide")} />
        </Section>
      </Page>
    </>
  );
}
