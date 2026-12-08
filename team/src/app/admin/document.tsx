/**
 * One contributor document (D-278): the text prepared for that person, or,
 * while it waits for review, a preview with each missing value marked. The
 * markdown is shown as written; the PDF opens in the system viewer.
 */
import { Alert, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Body, Button, Card, Notice } from "@/components/ui";
import { KeyValue, Row, StatusBadge, TextBlock, ViewScreen, formatDate, messageOf } from "@/components/kit";
import { openPanelFile } from "@/lib/files";
import { useView } from "@/lib/team";
import { statusLabel } from "@/lib/labels";
import { space, type } from "@/theme";

type DocumentView = {
  document: {
    item: {
      id: string;
      kind: "general_agreement" | "work_licence";
      status: "prepared" | "needs_review";
      reviewReasons: string[];
      templateVersion: string;
      textHash: string | null;
      createdAt: string;
      userId: string;
      userName: string;
      userRole: string;
      articleTitle: string | null;
      articleStatus: string | null;
    };
    ownerEmail: string;
    markdown: string | null;
    isPreview: boolean;
    unavailable: string | null;
  };
};

const KIND_LABELS = { general_agreement: "Genel Katkı Sağlayan Sözleşmesi", work_licence: "Eser Bazlı Kullanım Ruhsatı Formu" } as const;
const STATUS_LABELS = { prepared: "Hazır", needs_review: "İnceleme gerekiyor" } as const;

export default function ContributorDocumentScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const query = useView<DocumentView>("admin.document", { id }, { enabled: !!id });
  if (!id) {
    return (
      <>
        <Stack.Screen options={{ title: "Belge" }} />
        <Notice tone="warning">Belge seçilmedi.</Notice>
      </>
    );
  }
  return (
    <>
      <Stack.Screen options={{ title: "Katkı sağlayan belgesi" }} />
      <ViewScreen query={query}>
        {({ document }) => {
          const { item } = document;
          const label = KIND_LABELS[item.kind];
          return (
            <>
              <Stack.Screen options={{ title: label }} />
              <Card style={{ gap: space.xs }}>
                <Text style={type.title}>{label}</Text>
                <Row title={item.userName} subtitle={`${document.ownerEmail} · ${statusLabel(item.userRole)}`} onPress={() => router.push(`/admin/user/${item.userId}`)} />
                <KeyValue
                  label="Eser"
                  value={
                    <View style={{ alignItems: "flex-end", gap: 2, flexShrink: 1 }}>
                      <Text style={type.body}>{item.articleTitle ?? "—"}</Text>
                      {item.articleStatus ? <StatusBadge status={item.articleStatus} /> : null}
                    </View>
                  }
                />
                <KeyValue label="Durum" value={STATUS_LABELS[item.status]} />
                <KeyValue label="Hazırlanma" value={`${formatDate(item.createdAt, true)}${item.kind === "general_agreement" ? ` · sürüm ${item.templateVersion}` : ""}`} />
                {item.textHash ? (
                  <View style={{ gap: 2 }}>
                    <Text style={type.meta}>Metin özeti (SHA-256)</Text>
                    <Text selectable style={type.small}>
                      {item.textHash}
                    </Text>
                  </View>
                ) : null}
                {item.status === "prepared" ? (
                  <Button
                    label="PDF indir"
                    variant="secondary"
                    onPress={() => openPanelFile("contributor-document", item.id, `${label}.pdf`).catch((error: unknown) => Alert.alert("Dosya açılamadı", messageOf(error)))}
                  />
                ) : null}
              </Card>
              {item.reviewReasons.length > 0 ? <Notice tone="warning" title="İnceleme gerekiyor">{item.reviewReasons.join("\n")}</Notice> : null}
              {document.unavailable ? <Notice tone="danger">{document.unavailable}</Notice> : null}
              {document.markdown ? (
                <>
                  {document.isPreview ? (
                    <Body muted>Önizleme: bu belge henüz hazır değil. Metin bugünkü kayıtlardan çizildi; eksik bilgiler [EKSİK: …] olarak işaretli. Kaydedilmez, PDF’i yoktur.</Body>
                  ) : null}
                  <TextBlock text={document.markdown} />
                </>
              ) : null}
            </>
          );
        }}
      </ViewScreen>
    </>
  );
}
