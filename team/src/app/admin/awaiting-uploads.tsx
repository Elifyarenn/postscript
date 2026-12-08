/**
 * İmzalı sözleşme arşivi (D-291, D-303, D-334, D-335): who has not signed,
 * how many uploads wait for verification, which verified documents lack the
 * magazine-signed copy, which are signed by both sides, and who left. The
 * magazine-signed copy is for the archive only; the admin's verification
 * alone makes the contract count. Reminders only go into the mail queue.
 */
import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { Stack, router } from "expo-router";
import { Body, Button, Card } from "@/components/ui";
import { ActionButton, Chips, Expander, KeyValue, Row, Section, StatusBadge, ViewScreen, formatDate, messageOf } from "@/components/kit";
import { UploadForm } from "@/components/team/upload";
import { openPanelFile } from "@/lib/files";
import { useView } from "@/lib/team";
import { space, type } from "@/theme";

type AwaitingEntry = { userId: string; userName: string; documents: { id: string; label: string; rejected: boolean; pending: boolean }[]; lastReminderAt: string | null };
type Countersign = {
  id: string;
  memberId: string;
  memberName: string;
  isContract: boolean;
  articleTitle: string | null;
  version: number;
  fileMediaId: string;
  reviewedAt: string | null;
  countersignedMediaId: string | null;
  countersignedAt: string | null;
  countersignerName: string | null;
  former: boolean;
};
type Awaiting = { former: boolean; items: AwaitingEntry[]; countersign: Countersign[]; pendingVerifications: number };

const MAX_SIGNED_MB = 4;

function open(id: string, name: string) {
  openPanelFile("media", id, name).catch((error: unknown) => Alert.alert("Dosya açılamadı", messageOf(error)));
}

export default function AwaitingUploadsScreen() {
  const [list, setList] = useState<"current" | "former">("current");
  const query = useView<Awaiting>("admin.awaitingUploads", { former: list === "former" ? 1 : null });
  return (
    <>
      <Stack.Screen options={{ title: "İmzalı sözleşme arşivi" }} />
      <ViewScreen query={query}>
        {(data) => {
          const current = data.countersign.filter((row) => !row.former);
          const withoutMagazine = current.filter((row) => !row.countersignedMediaId);
          const bothSigned = current.filter((row) => row.countersignedMediaId);
          const formerSigned = data.countersign.filter((row) => row.former);
          const unsigned = data.items.reduce((sum, entry) => sum + entry.documents.length, 0);
          return (
            <>
              <Body muted>Herkesin belge durumu tek yerde. Doğruladığınız sözleşme onaylanmış sayılır; dergi imzalı (iki tarafça imzalı) PDF yalnızca arşiv içindir, yüklenmemesi hiçbir işlemi engellemez.</Body>
              <Card style={{ gap: 2 }}>
                <KeyValue label="Doğrulama bekleyen" value={`${data.pendingVerifications} belge`} />
                <KeyValue label="Dergi imzalı yüklenmemiş" value={`${withoutMagazine.length} belge`} />
                <KeyValue label="İki tarafça imzalı" value={`${bothSigned.length} belge`} />
                <KeyValue label="Ayrılanların doğrulanmış belgeleri" value={`${formerSigned.length} belge`} />
              </Card>
              {data.pendingVerifications > 0 ? (
                <Row title={`Doğrulama bekleyenler (${data.pendingVerifications})`} subtitle="Sözleşme sürümleri sayfasındaki doğrulama listesinden doğrulayın ya da reddedin." onPress={() => router.push("/admin/agreements")} />
              ) : null}

              <Chips
                options={[
                  { value: "current", label: "İmzalamayanlar" },
                  { value: "former", label: "Dergiden ayrılanlar" },
                ]}
                value={list}
                onChange={(next) => setList(next ?? "current")}
              />
              {data.former ? (
                <Section title={`İmzalamadıkları belgeler (${data.items.length} kişi)`}>
                  <Body muted>Artık katkı vermeyenler. Üstteki listelere ve hatırlatmalara girmezler; imzaladıkları belgeler hukuki kayıt olarak durur.</Body>
                  {data.items.length === 0 ? <Body muted>Ayrılanlardan imzalanmamış belge yok.</Body> : null}
                  {data.items.map((entry) => (
                    <AwaitingCard key={entry.userId} entry={entry} former />
                  ))}
                </Section>
              ) : (
                <Section title={`İmzalamayanlar (${data.items.length} kişi · ${unsigned} belge)`}>
                  <Body muted>
                    Hazır belgesi gönderilmiş, imzalı kopyasını henüz yüklemeyen (ya da yüklediği reddedilen) kişiler. Hatırlatma düğmeleri maili yalnızca kuyruğa alır; göndermek için E-posta kuyruğunda “Kuyruğu şimdi işle”. Her basış yeni bir hatırlatma kuyruğa alır. Kişi imzalı PDF’i başka yoldan gönderdiyse “Kişi adına yükle” ile yükleyin. Yazar durumu “Donduruldu” olanlar bu listede yer almaz.
                  </Body>
                  {data.items.length > 0 ? (
                    <ActionButton
                      action="admin.queueUploadReminders"
                      fields={{ userId: "all" }}
                      label={`Hepsine hatırlatma maili kuyruğa al (${data.items.length} kişi)`}
                      confirm={`${data.items.length} kişiye imzalı belge hatırlatması kuyruğa alınacak.`}
                    />
                  ) : null}
                  {data.items.length === 0 ? <Body muted>Yüklemesi beklenen belge yok.</Body> : null}
                  {data.items.map((entry) => (
                    <AwaitingCard key={entry.userId} entry={entry} former={false} />
                  ))}
                </Section>
              )}

              <Section title={`Dergi imzalı yüklenmeyen belgeler (${withoutMagazine.length})`}>
                <Body muted>Katkı sağlayanın imzaladığı ve sizin doğruladığınız, dergi imzalı kopyası henüz yüklenmemiş belgeler. Sözleşme zaten onaylı; bu kopya arşiv içindir.</Body>
                {withoutMagazine.length === 0 ? <Body muted>Dergi imzalı kopyası eksik belge yok.</Body> : null}
                {withoutMagazine.map((row) => (
                  <SignedCard key={row.id} row={row} />
                ))}
              </Section>
              <Section title={`İki tarafça imzalı belgeler (${bothSigned.length})`}>
                {bothSigned.length === 0 ? <Body muted>Henüz iki tarafça imzalı belge yok.</Body> : null}
                {bothSigned.map((row) => (
                  <SignedCard key={row.id} row={row} />
                ))}
              </Section>
              <Section title={`Ayrılanların imzaladığı ve doğrulanan belgeler (${formerSigned.length})`}>
                {formerSigned.length === 0 ? <Body muted>Ayrılanlardan doğrulanmış belge yok.</Body> : null}
                {formerSigned.map((row) => (
                  <SignedCard key={row.id} row={row} />
                ))}
              </Section>
            </>
          );
        }}
      </ViewScreen>
    </>
  );
}

function AwaitingCard({ entry, former }: { entry: AwaitingEntry; former: boolean }) {
  return (
    <Card style={{ gap: space.sm }}>
      <Row title={entry.userName} meta={former ? null : `Son hatırlatma: ${entry.lastReminderAt ? formatDate(entry.lastReminderAt, true) : "—"}`} onPress={() => router.push(`/admin/user/${entry.userId}`)} />
      {entry.documents.map((document) => (
        <View key={document.id} style={{ gap: space.xs }}>
          <Text style={type.body}>{document.label}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
            {document.rejected ? <StatusBadge label={former ? "Reddedildi" : "Reddedildi, yeniden bekleniyor"} tone="bad" /> : null}
            {document.pending ? <StatusBadge label="Yüklendi, inceleniyor" tone="warn" /> : null}
          </View>
          {/* For the member who signed but could not upload, e.g. from a phone (D-303) */}
          {!former ? (
            <Expander title="Kişi adına yükle">
              <UploadForm action="admin.uploadSignedContractForMember" fields={{ documentId: document.id }} types={["application/pdf"]} maxMb={MAX_SIGNED_MB} label="Kişinin imzaladığı PDF" />
            </Expander>
          ) : null}
        </View>
      ))}
      {!former ? <ActionButton action="admin.queueUploadReminders" fields={{ userId: entry.userId }} label="Hatırlatma maili" compact /> : null}
    </Card>
  );
}

function SignedCard({ row }: { row: Countersign }) {
  return (
    <Card style={{ gap: space.sm }}>
      <Text style={type.heading}>{row.memberName}</Text>
      <Text style={type.small}>{row.isContract ? `Genel Katkı Sağlayan Sözleşmesi · v${row.version}` : `Ruhsat formu · ${row.articleTitle ?? "—"}`}</Text>
      {row.reviewedAt ? <Text style={type.meta}>{`Doğrulandı ${formatDate(row.reviewedAt, true)}`}</Text> : null}
      <Button label="Katkı sağlayanın imzaladığı PDF" variant="secondary" compact onPress={() => open(row.fileMediaId, `imzali-${row.memberName}.pdf`)} />
      {row.countersignedMediaId ? (
        <>
          <StatusBadge label={`Dergi imzalı yüklendi · ${row.countersignerName ?? "—"} · ${formatDate(row.countersignedAt, true)}`} tone="good" />
          <Button label="İki tarafça imzalı PDF" variant="secondary" compact onPress={() => open(row.countersignedMediaId!, `iki-tarafli-${row.memberName}.pdf`)} />
        </>
      ) : (
        <StatusBadge label="Dergi imzalı yüklenmedi" tone="warn" />
      )}
      <Expander title={row.countersignedMediaId ? "Yenisiyle değiştir" : "Dergi imzalı PDF yükle"}>
        <UploadForm action="admin.uploadCountersigned" fields={{ id: row.id }} types={["application/pdf"]} maxMb={MAX_SIGNED_MB} label="Dergi imzalı PDF" />
      </Expander>
    </Card>
  );
}
