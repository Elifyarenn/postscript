/**
 * Yazar başvuruları, aşama 2 (yönetim onayı): the admin decides on the
 * applications an editor approved; approving defines the contract the
 * applicant will sign. Below, the whole pipeline.
 */
import { Alert, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { Body, Button, Card, Notice } from "@/components/ui";
import { ActionForm, Row, Section, StatusBadge, ViewScreen, formatDate, messageOf } from "@/components/kit";
import { ApplicationDetails } from "@/app/editor/applications";
import type { AdminApplication } from "@/app/admin/user/[id]";
import { openPanelFile } from "@/lib/files";
import { useView } from "@/lib/team";
import { space } from "@/theme";

function SampleButton({ item }: { item: AdminApplication }) {
  if (!item.sampleMediaId) return null;
  return (
    <Button
      label="Örnek eseri indir"
      variant="ghost"
      compact
      onPress={() => openPanelFile("media", item.sampleMediaId!, "ornek-eser").catch((error: unknown) => Alert.alert("Açılamadı", messageOf(error)))}
    />
  );
}

export default function AdminApplications() {
  const router = useRouter();
  const query = useView<{ queue: AdminApplication[]; all: AdminApplication[] }>("admin.applications");
  return (
    <>
      <Stack.Screen options={{ title: "Yazar başvuruları" }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            <Body muted>Aşama 2: yönetim onayı. Onaylanan başvuruya sözleşme tanımlanır.</Body>
            <Section title={`Yönetim onayı bekleyenler (${data.queue.length})`}>
              {data.queue.length === 0 ? <Body muted>Onay bekleyen başvuru yok.</Body> : null}
              {data.queue.map((item) => (
                <Card key={item.id} style={{ gap: space.sm }}>
                  <ApplicationDetails item={item} />
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
                    <Button label="Hesabı aç" variant="ghost" compact onPress={() => router.push(`/admin/user/${item.applicantId}`)} />
                    <SampleButton item={item} />
                  </View>
                  <ActionForm
                    action="admin.adminApproveApplication"
                    hidden={{ applicationId: item.id }}
                    fields={[{ name: "note", label: "Not (isteğe bağlı)", kind: "text", max: 1000 }]}
                    submitLabel="Onayla ve sözleşme tanımla"
                    confirm="Başvuru onaylanır; yazar sözleşmesi tanımlanır ve başvuru sahibi imzaya davet edilir."
                  />
                  <ActionForm
                    action="admin.adminRejectApplication"
                    hidden={{ applicationId: item.id }}
                    fields={[{ name: "note", label: "Ret gerekçesi (başvuru sahibine e-posta ile gider)", kind: "multiline", required: true, max: 1000 }]}
                    submitLabel="Reddet"
                    danger
                    confirm="Başvuru reddedilir ve başvurana bildirilir."
                  />
                </Card>
              ))}
            </Section>

            <Section title={`Tüm başvurular (${data.all.length})`}>
              {data.all.length === 0 ? <Body muted>Henüz başvuru yok.</Body> : null}
              {data.all.map((item) => (
                <Row
                  key={item.id}
                  title={item.applicantName ?? "?"}
                  subtitle={item.applicantEmail}
                  meta={[
                    `Başvuru ${formatDate(item.submittedAt, true)}`,
                    item.editorReviewedAt ? `Editör: ${item.editorName ?? "—"} · ${formatDate(item.editorReviewedAt)}` : null,
                    item.adminReviewedAt ? `Yönetim: ${item.adminName ?? "—"} · ${formatDate(item.adminReviewedAt)}` : null,
                    item.sampleMediaId ? "Örnek eser var" : null,
                  ]
                    .filter(Boolean)
                    .join("\n")}
                  badge={<StatusBadge status={item.status} />}
                  onPress={() => router.push(`/admin/user/${item.applicantId}`)}
                />
              ))}
            </Section>

            <Notice tone="info">Onaylanan başvuruya o anki güncel sözleşme sürümü tanımlanır; başvuru sahibi imzaladığında hesabı otomatik olarak yazar rolüne geçer.</Notice>
          </>
        )}
      </ViewScreen>
    </>
  );
}
