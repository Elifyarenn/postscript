/**
 * The contract page, shared by writers and çizers (D-275, D-288, D-289): the
 * text to sign until a signed copy is verified, the upload of the signed PDF,
 * prepared documents (contract, licence forms) to download and sign, and the
 * electronic licences already accepted.
 */
import { Text, View, Alert } from "react-native";
import { Body, Button, Card, Notice } from "@/components/ui";
import { Section, StatusBadge, TextBlock, formatDate, messageOf } from "@/components/kit";
import { UploadForm } from "@/components/team/upload";
import { openPanelFile } from "@/lib/files";
import { statusLabel } from "@/lib/labels";
import { space, type } from "@/theme";

type Upload = { id: string; status: string; version: number | null; uploadedAt: string; reviewedAt: string | null; rejectionReason: string | null; contributorDocumentId: string | null; isContract: boolean; articleTitle: string | null };
type Document = { id: string; kind: string; status: string; articleTitle: string | null; createdAt: string };
type Accepted = { id: string; workTitle: string; kind: string; acceptedAt: string };

export type ContractData = {
  signsContract: boolean;
  current: { version: number; publishedAt: string | null } | null;
  verified: Upload | null;
  pending: Upload | null;
  latest: Upload | null;
  contractDocument: boolean;
  textMarkdown: string | null;
  renderError: string | null;
  uploads: Upload[];
  documents: Document[];
  acceptedLicences: Accepted[];
  maxUploadMb: number;
  contributionRole?: string | null;
};

const KIND_LABEL: Record<string, string> = { general_agreement: "Yazar Sözleşmesi", work_licence: "Eser ruhsatı formu" };

function open(kind: "contributor-document" | "licence", id: string, name: string) {
  openPanelFile(kind, id, name).catch((error: unknown) => Alert.alert("Dosya açılamadı", messageOf(error)));
}

export function ContractView({ data }: { data: ContractData }) {
  return (
    <>
      {!data.signsContract ? <Notice>Yöneticiler için sözleşme istenmez (D-305).</Notice> : null}
      {data.verified ? (
        <Notice tone="success" title="Sözleşmeniz doğrulandı">{`Sürüm ${data.verified.version ?? "?"} · ${formatDate(data.verified.reviewedAt)}`}</Notice>
      ) : data.pending ? (
        <Notice tone="warning" title="Yönetici doğrulaması bekleniyor">{`Yüklendi: ${formatDate(data.pending.uploadedAt, true)}`}</Notice>
      ) : data.latest?.status === "rejected" ? (
        <Notice tone="danger" title="İmzalı kopya kabul edilmedi">{data.latest.rejectionReason ?? "Yeniden yükleyin."}</Notice>
      ) : null}
      {data.renderError ? <Notice tone="danger">{data.renderError}</Notice> : null}
      {data.textMarkdown ? (
        <Section title={`Sözleşme metni${data.current ? ` · sürüm ${data.current.version}` : ""}`}>
          <TextBlock text={data.textMarkdown} />
        </Section>
      ) : null}
      {data.signsContract && !data.verified && !data.pending && !data.contractDocument ? (
        <Card style={{ gap: space.sm }}>
          <Text style={type.heading}>İmzalı sözleşmeyi yükle</Text>
          <Body muted>{`Yazdırıp imzaladığınız sözleşmenin taramasını PDF olarak yükleyin (en fazla ${data.maxUploadMb} MB).`}</Body>
          <UploadForm action="writer.uploadSignedContract" types={["application/pdf"]} maxMb={data.maxUploadMb} label="PDF seç" />
        </Card>
      ) : null}
      <Section title="Belgelerim">
        {data.documents.length === 0 ? <Body muted>Hazırlanmış belge yok.</Body> : null}
        {data.documents.map((doc) => {
          const signed = data.uploads.find((upload) => upload.contributorDocumentId === doc.id);
          return (
            <Card key={doc.id} style={{ gap: space.sm }}>
              <Text style={type.heading}>{`${KIND_LABEL[doc.kind] ?? doc.kind}${doc.articleTitle ? ` · ${doc.articleTitle}` : ""}`}</Text>
              <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap" }}>
                <StatusBadge status={doc.status} />
                {signed ? <StatusBadge status={signed.status} label={`İmzalı kopya: ${statusLabel(signed.status)}`} /> : null}
              </View>
              {signed?.rejectionReason ? <Notice tone="danger">{signed.rejectionReason}</Notice> : null}
              <Button label="PDF'yi aç" variant="secondary" onPress={() => open("contributor-document", doc.id, `${KIND_LABEL[doc.kind] ?? "belge"}.pdf`)} />
              {doc.status === "prepared" && (!signed || signed.status === "rejected") ? (
                <UploadForm action="writer.uploadSignedContract" fields={{ documentId: doc.id }} types={["application/pdf"]} maxMb={data.maxUploadMb} label="İmzalı kopyayı seç" />
              ) : null}
            </Card>
          );
        })}
      </Section>
      <Section title="Onayladığım ruhsatlar">
        {data.acceptedLicences.length === 0 ? <Body muted>Henüz elektronik ruhsat onayı yok.</Body> : null}
        {data.acceptedLicences.map((row) => (
          <Card key={row.id} style={{ gap: space.xs }}>
            <Text style={type.name}>{row.workTitle}</Text>
            <Text style={type.meta}>{formatDate(row.acceptedAt, true)}</Text>
            <Button label="Ruhsat PDF'si" variant="ghost" compact onPress={() => open("licence", row.id, `ruhsat-${row.workTitle}.pdf`)} />
          </Card>
        ))}
      </Section>
    </>
  );
}
