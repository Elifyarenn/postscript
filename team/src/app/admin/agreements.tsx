/**
 * Sözleşme sürümleri (D-275..D-340, D-378, D-387): versions from the template,
 * accepted electronic licences, unlicensed works of removed writers, the
 * contributor documents and their mails, and the signed copies to verify.
 * Every step that publishes, mails, deletes or changes a verification asks
 * first; the panel checks every rule again.
 */
import { Alert, Text, View } from "react-native";
import { Stack, router } from "expo-router";
import { Body, Button, Card, Notice } from "@/components/ui";
import { ActionButton, ActionForm, Expander, KeyValue, Row, Section, StatusBadge, ViewScreen, formatDate, messageOf } from "@/components/kit";
import { UploadForm } from "@/components/team/upload";
import { openPanelFile } from "@/lib/files";
import { useView } from "@/lib/team";
import { useSession } from "@/lib/session";
import { statusLabel } from "@/lib/labels";
import { space, type } from "@/theme";

type Version = { id: string; version: number; title: string; bodyHash: string; publishedAt: string | null; isCurrent: boolean };
type Person = { id: string; displayName: string; email: string; writerStatus: string | null };
type Signed = {
  id: string;
  status: "pending" | "approved" | "rejected";
  version: number;
  isCurrentVersion: boolean;
  fileMediaId: string;
  uploadedAt: string;
  reviewedAt: string | null;
  rejectionReason: string | null;
  memberId: string;
  memberName: string;
  memberRole: string;
  memberIsMainEditor: boolean;
  memberIsIllustrator: boolean;
  reviewerName: string | null;
  articleTitle: string | null;
  isContract: boolean;
};
type Licence = { id: string; workTitle: string; templateVersion: string; acceptedAt: string; textHash: string; personName: string; userId: string; kind: "drawing" | "article" };
type Unlicensed = { id: string; title: string; status: string; authorId: string; authorName: string };
type DocumentItem = {
  id: string;
  kind: "general_agreement" | "work_licence";
  status: "prepared" | "needs_review";
  reviewReasons: string[];
  templateVersion: string;
  createdAt: string;
  userId: string;
  userName: string;
  userRole: string;
  articleTitle: string | null;
  mailState: "sent" | "queued" | "failed" | "not_sent";
  mailedAt: string | null;
  hasSignedCopy: boolean;
  ownerReachable: boolean;
};
type AgreementsData = {
  versions: Version[];
  report: { current: Version | null; accepted: (Person & { acceptedAt: string })[]; pending: Person[] };
  signed: Signed[];
  licences: Licence[];
  unlicensed: Unlicensed[];
  documents: DocumentItem[];
  settings: Record<string, string | null>;
  licenceScopes: { issues: { id: string; number: number; title: string | null }[]; authors: { id: string; displayName: string; email: string }[] };
  commercialUse: boolean;
  template: { file: string; hash: string; placeholders: string[]; alreadyVersioned: boolean };
};

const MAX_SIGNED_MB = 4;

const DOCUMENT_KIND_LABELS = { general_agreement: "Genel Katkı Sağlayan Sözleşmesi", work_licence: "Eser Bazlı Kullanım Ruhsatı Formu" } as const;
const DOCUMENT_STATUS_LABELS = { prepared: "Hazır", needs_review: "İnceleme gerekiyor" } as const;
const MAIL_STATE_LABELS = { sent: "Gönderildi", queued: "Kuyrukta", failed: "Gönderilemedi (E-posta kuyruğu)", not_sent: "Gönderilmedi" } as const;
const CONTRACT_STATUS = { pending: "İnceleniyor", approved: "Onaylandı", rejected: "Reddedildi" } as const;
// A licence form is in force on both signatures; the upload is only archived (D-340)
const LICENCE_STATUS = { pending: "Yüklendi · arşiv kontrolü bekliyor", approved: "Yüklendi · arşivde doğrulandı", rejected: "Kopya kabul edilmedi · yeniden yükleyin" } as const;
/** Every placeholder the panel's dictionary can fill, as the web agreements page lists them. */
const KNOWN_PLACEHOLDERS = [
  "agreement.version",
  "agreement.published_at",
  "agreement.body_hash",
  "dergi.ortak_1",
  "dergi.ortak_2",
  "dergi.adres",
  "dergi.eposta",
  "dergi.domain",
  "dergi.sehir",
  "yazar.ad_soyad",
  "yazar.dogum_tarihi",
  "yazar.eposta",
  "yazar.mahlas",
  "katki.ad_soyad",
  "katki.rol",
  "katki.dogum_tarihi",
  "katki.eposta",
  "katki.mahlas",
  "kvkk.version",
  "acceptance.accepted_at",
  "acceptance.ip",
];
const PLACEHOLDER_BY_KEY: Record<string, string> = {
  publisher_partner_1: "dergi.ortak_1",
  publisher_partner_2: "dergi.ortak_2",
  publisher_address: "dergi.adres",
  publisher_email: "dergi.eposta",
  public_domain: "dergi.domain",
  jurisdiction_city: "dergi.sehir",
};

function open(kind: "contributor-document" | "licence" | "media", id: string, name: string) {
  openPanelFile(kind, id, name).catch((error: unknown) => Alert.alert("Dosya açılamadı", messageOf(error)));
}

export default function AgreementsScreen() {
  const query = useView<AgreementsData>("admin.agreements");
  const { team } = useSession();
  return (
    <>
      <Stack.Screen options={{ title: "Sözleşme sürümleri" }} />
      <ViewScreen query={query}>{(data) => <AgreementsBody data={data} meId={team?.me.id ?? null} />}</ViewScreen>
    </>
  );
}

function AgreementsBody({ data, meId }: { data: AgreementsData; meId: string | null }) {
  const drafts = data.versions.filter((version) => version.publishedAt === null);
  const current = data.versions.find((version) => version.isCurrent) ?? null;
  const missingSettings = Object.entries(data.settings)
    .filter(([, value]) => !value)
    .map(([key]) => key);
  const unknown = data.template.placeholders.filter((name) => !KNOWN_PLACEHOLDERS.includes(name));
  const replaceable = current !== null && !data.signed.some((row) => row.version === current.version);

  // The counts follow what each action will do (D-316)
  const sent = data.documents.filter((row) => row.mailState === "sent");
  const unsent = data.documents.filter((row) => row.mailState !== "sent");
  const clearable = unsent.filter((row) => row.mailState !== "queued" && !row.hasSignedCopy).length;
  const queued = unsent.filter((row) => row.mailState === "queued").length;
  const preparedByUser = new Map<string, number>();
  const bulkRecipients = new Set<string>();
  for (const row of unsent) {
    if (row.status === "prepared" && row.mailState !== "queued") {
      preparedByUser.set(row.userId, (preparedByUser.get(row.userId) ?? 0) + 1);
      if (row.ownerReachable) bulkRecipients.add(row.userId);
    }
  }
  const reviewCount = data.documents.filter((row) => row.status === "needs_review").length;
  const ordered = [...data.signed.filter((row) => row.status === "pending"), ...data.signed.filter((row) => row.status !== "pending")];

  return (
    <>
      <Body muted>Sözleşme metni depodaki şablon dosyasıdır. Metin değişikliği yeni sürüm demektir.</Body>
      <Notice tone="warning" title="Yayınlamanın sonuçları">
        Yeni bir sürüm yayınlandığında bu sürüm güncel sözleşme olur. Önceki sürüm için doğrulanmış imzalı sözleşmeler yeni sürümü kapsamaz; üyeler yeni sürümü imzalayıp yükler (D-275).
      </Notice>
      <Row title="İmzalı sözleşme arşivi" subtitle="İmzalamayanlar, hatırlatma, kişi adına yükleme, dergi imzalı kopyalar" onPress={() => router.push("/admin/awaiting-uploads")} />

      <Section title="Şablon">
        <Card style={{ gap: space.sm }}>
          <KeyValue label="Dosya" value={`contracts/${data.template.file}`} />
          <Text style={type.meta}>Metin özeti (sha256)</Text>
          <Text selectable style={type.small}>
            {data.template.hash}
          </Text>
          <Text style={type.meta}>{`Yer tutucular (${data.template.placeholders.length})`}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
            {data.template.placeholders.map((name) => (
              <StatusBadge key={name} label={name} tone={KNOWN_PLACEHOLDERS.includes(name) ? "neutral" : "bad"} />
            ))}
          </View>
          {/* The same order of checks as the web page: one state, one way forward */}
          {unknown.length > 0 ? (
            <Notice tone="danger" title="Sözlük dışı yer tutucu var">{`Şablon şu yer tutucuları kullanıyor ama sözlükte karşılıkları yok: ${unknown.join(", ")}. Bu hâliyle yayınlanamaz.`}</Notice>
          ) : missingSettings.length > 0 ? (
            <Notice tone="warning" title="Yayıncı bilgileri eksik">
              {`${missingSettings.map((key) => PLACEHOLDER_BY_KEY[key] ?? key).join(", ")}. Ayarlar sayfasından doldurulmadan hiçbir sözleşme render edilemez.`}
            </Notice>
          ) : data.template.alreadyVersioned ? (
            <Notice>Bu şablon metni zaten bir sürüm olarak kayıtlı. Yeni sürüm için önce dosyayı değiştirin.</Notice>
          ) : replaceable && current ? (
            <>
              <Body muted>{`Güncel sürüm (v${current.version}) için henüz imzalı sözleşme yüklenmedi. Şablonun metni v${current.version}'in metni olarak konabilir; sürüm numarası ve yayın tarihi aynı kalır, eski metin denetim kaydında saklanır (D-283).`}</Body>
              <ActionButton
                action="admin.replaceCurrentVersionText"
                fields={{ versionId: current.id }}
                label={`Şablonu v${current.version} yap`}
                variant="primary"
                confirm={`v${current.version}'in metni şablondaki Genel Katkı Sağlayan Sözleşmesi ile değiştirilecek. Eski metin denetim kaydında saklanır.`}
              />
            </>
          ) : (
            <ActionButton action="admin.createVersionFromTemplate" fields={{}} label="Şablondan sürüm oluştur" variant="primary" />
          )}
        </Card>
      </Section>

      {drafts.map((draft) => (
        <Card key={draft.id} style={{ gap: space.sm }}>
          <Text style={type.heading}>{`Taslak v${draft.version}`}</Text>
          <Text selectable style={type.meta}>
            {draft.bodyHash}
          </Text>
          <ActionButton
            action="admin.publishAgreement"
            fields={{ versionId: draft.id }}
            label="Bu sürümü yayınla"
            variant="primary"
            confirm="Bu sürüm yayınlanacak ve güncel sözleşme olacak. Tüm aktif yazarlar yeni sürümü onaylayana kadar sözleşme bekliyor durumuna alınır."
          />
        </Card>
      ))}

      <Section title="Sürümler">
        {data.versions.length === 0 ? <Body muted>Henüz sürüm yok.</Body> : null}
        {data.versions.map((version) => (
          <Card key={version.id} style={{ gap: 2 }}>
            <KeyValue label={`v${version.version}`} value={version.isCurrent ? "güncel" : version.publishedAt ? "eski" : "taslak"} />
            <KeyValue label="Yayın" value={formatDate(version.publishedAt)} />
            <Text selectable numberOfLines={1} style={type.meta}>
              {version.bodyHash}
            </Text>
          </Card>
        ))}
      </Section>

      {/* Works handed in since D-387 carry their own accepted form */}
      <Section title={`Elektronik ruhsatlar (${data.licences.length})`}>
        {data.licences.length === 0 ? <Body muted>Henüz elektronik olarak kabul edilmiş ruhsat yok.</Body> : null}
        {data.licences.map((licence) => (
          <Card key={licence.id} style={{ gap: space.xs }}>
            <Text style={type.heading}>{licence.workTitle}</Text>
            <Text style={type.meta}>{`${licence.personName} · ${licence.kind === "drawing" ? "Çizim" : "Yazı"} · ${formatDate(licence.acceptedAt, true)}`}</Text>
            <Button label="Ruhsat PDF'ini aç" variant="secondary" compact onPress={() => open("licence", licence.id, `ruhsat-${licence.workTitle}.pdf`)} />
          </Card>
        ))}
      </Section>

      {data.unlicensed.length > 0 ? (
        <Section title={`Yazarlıktan çıkarılanların ruhsatsız eserleri (${data.unlicensed.length})`}>
          <Body muted>
            Yazarı artık yazar rolünde olmayan ve imzalı ruhsat formu yüklenmemiş eserler. Kaldırılan eser sitede ve panelde görünmez olur; kaydı ve sürüm geçmişi saklanır. Bu eserler için hazırlanmış, gönderilmemiş belgeler de silinir. Yalnızca aşağıda listelenenler kaldırılır.
          </Body>
          {data.unlicensed.map((work) => (
            <Row key={work.id} title={work.title} subtitle={work.authorName} badge={<StatusBadge status={work.status} />} onPress={() => router.push(`/admin/user/${work.authorId}`)} />
          ))}
          <ActionButton
            action="admin.removeUnlicensedFormerWriterWorks"
            fields={{ ids: data.unlicensed.map((work) => work.id).join(",") }}
            label={`Bu ${data.unlicensed.length} eseri kaldır`}
            variant="danger"
            confirm={`${data.unlicensed.length} eser siteden ve panelden kaldırılacak (yayımlanmış olanlar dahil). Kayıtları ve sürüm geçmişi saklanır.`}
          />
        </Section>
      ) : null}

      <Section title="Katkı sağlayan belgeleri">
        <Body muted>
          Güncel sürümün Genel Katkı Sağlayan Sözleşmesi her katkı sağlayana, Eser Bazlı Kullanım Ruhsatı Formu her esere hazırlanır. Kayıtlarda olmayan ya da şüpheli bir bilgi tahminle doldurulmaz; belge “İnceleme gerekiyor” olarak kalır. Hazırlamak e-posta göndermez. E-postayla gönderilmiş belgeler ayrı listelenir; yeniden gönderilmez ve silinmez.
        </Body>
        <Expander title={`Ruhsat formlarında ticari kullanım · şu an ${data.commercialUse ? "Dahil" : "Hariç"}`}>
          <Body muted>
            “Dahil” seçilirse bundan sonra hazırlanan formlar ücretli basılı ve dijital sayıya, aboneliğe, reklam gelirine ve sponsorluğa izin verir (formun 7. maddesi); ruhsat yine bedelsizdir. Hazırlanmış formlar değişmez: seçimi değiştirdikten sonra gönderilmemiş formları yeni seçimle almak için önce silip yeniden hazırlayın.
          </Body>
          <ActionForm
            key={String(data.commercialUse)}
            action="admin.setLicenceCommercialUse"
            initial={{ commercialUse: data.commercialUse ? "included" : "excluded" }}
            fields={[
              {
                name: "commercialUse",
                label: "Ticari kullanım",
                kind: "choice",
                required: true,
                options: [
                  { value: "excluded", label: "Hariç (yalnızca ücretsiz mecralar)" },
                  { value: "included", label: "Dahil (ücretli dergi, abonelik, reklam, sponsorluk)" },
                ],
              },
            ]}
            confirm="Bundan sonra hazırlanan ruhsat formlarının ticari kullanım maddesi değişecek."
          />
        </Expander>
        <View style={{ gap: space.sm }}>
          <ActionButton
            action="admin.prepareContributorDocuments"
            fields={{}}
            label="Belgeleri hazırla (e-posta gönderilmez)"
            variant="primary"
            confirm="Eksik sözleşme ve ruhsat belgeleri hazırlanacak. E-posta gönderilmez."
          />
          {bulkRecipients.size > 0 ? (
            <ActionButton
              action="admin.queueAllContributorDocuments"
              fields={{}}
              label={`Gönderilmemiş hazır belgeleri mail kuyruğuna al (${bulkRecipients.size} kişi)`}
              confirm={`${bulkRecipients.size} kişiye henüz gönderilmemiş hazır belgeleri PDF ekiyle e-posta kuyruğuna yazılacak; gönderilmiş belgeler tekrar gitmez.`}
            />
          ) : null}
          {queued > 0 ? (
            <ActionButton
              action="admin.withdrawQueuedDocumentMails"
              fields={{}}
              label={`Kuyruktaki belge maillerini geri al (${queued} belge)`}
              confirm={`Kuyrukta bekleyen ve henüz gönderilmemiş belge e-postaları silinecek; ${queued} belge gönderilmemiş hâline döner.`}
            />
          ) : null}
          {clearable > 0 ? (
            <ActionButton
              action="admin.clearContributorDocuments"
              fields={{}}
              label={`Gönderilmemiş belgelerin hepsini sil (${clearable})`}
              variant="danger"
              confirm={`Henüz gönderilmemiş ${clearable} belge silinecek. E-postayla gönderilmiş ya da kuyrukta bekleyen belgelere ve yüklenen imzalı sözleşmelere dokunulmaz.`}
            />
          ) : null}
        </View>
        {data.licenceScopes.issues.length > 0 ? (
          <Expander title="Bir sayının ruhsat formlarını hazırla">
            <Body muted>Yalnızca seçilen sayıdaki eserlerin ruhsat formları (ve yazarlarının eksik genel sözleşmesi) hazırlanır; kişi seçilirse yalnızca onunkiler. E-posta gönderilmez.</Body>
            <ActionForm
              action="admin.prepareIssueLicences"
              initial={{ userId: "" }}
              fields={[
                {
                  name: "issueId",
                  label: "Sayı",
                  kind: "choice",
                  required: true,
                  options: data.licenceScopes.issues.map((issue) => ({ value: issue.id, label: `Sayı ${issue.number} · ${issue.title || "(başlıksız)"}` })),
                },
                {
                  name: "userId",
                  label: "Kişi",
                  kind: "choice",
                  options: [{ value: "", label: "Sayıdaki herkes" }, ...data.licenceScopes.authors.map((author) => ({ value: author.id, label: `${author.displayName} · ${author.email}` }))],
                },
              ]}
              submitLabel="Ruhsat formlarını hazırla"
            />
          </Expander>
        ) : null}
        {data.documents.length === 0 ? (
          <Body muted>Henüz hazırlanmış belge yok.</Body>
        ) : (
          <Text style={type.meta}>{`${data.documents.length} belge · ${reviewCount} inceleme gerekiyor · ${sent.length} e-postayla gönderildi`}</Text>
        )}
      </Section>

      {data.documents.length > 0 ? (
        <>
          <Section title={`Gönderilmeyenler (${unsent.length})`}>
            {unsent.length === 0 ? <Body muted>Gönderilmemiş belge yok.</Body> : null}
            {unsent.map((row, index) => (
              <DocumentCard key={row.id} row={row} mailCount={unsent[index - 1]?.userId !== row.userId ? (preparedByUser.get(row.userId) ?? 0) : 0} />
            ))}
          </Section>
          <Section title={`E-postayla gönderilenler (${sent.length})`}>
            {sent.length === 0 ? <Body muted>Henüz e-postayla gönderilen belge yok.</Body> : null}
            {sent.map((row) => (
              <DocumentCard key={row.id} row={row} mailCount={0} />
            ))}
          </Section>
        </>
      ) : null}

      <Section title="İmzalı sözleşme doğrulaması">
        <Body muted>Üyelerin yüklediği imzalı PDF’ler. Dosyayı açıp kontrol edin; doğrulamak ya da nedenini yazarak reddetmek sizin işinizdir. Kendi yüklediğiniz dosyayı diğer yönetici doğrular.</Body>
        {ordered.length === 0 ? <Body muted>Henüz yüklenmiş imzalı sözleşme yok.</Body> : null}
        {ordered.map((row) => (
          <SignedCard key={row.id} row={row} meId={meId} />
        ))}
      </Section>

      <Section title="Doğrulama raporu (güncel sürüm)">
        {data.report.current === null ? (
          <Body muted>Yayınlanmış sürüm yok.</Body>
        ) : (
          <>
            <Card style={{ gap: space.xs }}>
              <Text style={type.heading}>{`Doğrulananlar (${data.report.accepted.length})`}</Text>
              {data.report.accepted.length === 0 ? <Body muted>Henüz doğrulanan sözleşme yok.</Body> : null}
              {data.report.accepted.map((row) => (
                <KeyValue key={row.id} label={row.displayName} value={formatDate(row.acceptedAt, true)} />
              ))}
            </Card>
            <Card style={{ gap: space.xs }}>
              <Text style={type.heading}>{`Bekleyenler (${data.report.pending.length})`}</Text>
              {data.report.pending.length === 0 ? <Body muted>Bekleyen yazar yok.</Body> : null}
              {data.report.pending.map((row) => (
                <Body key={row.id}>{row.displayName}</Body>
              ))}
            </Card>
          </>
        )}
      </Section>
    </>
  );
}

function DocumentCard({ row, mailCount }: { row: DocumentItem; mailCount: number }) {
  const label = DOCUMENT_KIND_LABELS[row.kind];
  return (
    <Card style={{ gap: space.sm }}>
      <Text style={type.heading}>{`${label}${row.kind === "general_agreement" ? ` · v${row.templateVersion}` : ""}`}</Text>
      <Text style={type.small}>{`${row.userName} · ${statusLabel(row.userRole)}${row.articleTitle ? ` · ${row.articleTitle}` : ""}`}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
        <StatusBadge label={DOCUMENT_STATUS_LABELS[row.status]} tone={row.status === "prepared" ? "good" : "warn"} />
        <StatusBadge label={MAIL_STATE_LABELS[row.mailState]} tone={row.mailState === "failed" ? "bad" : row.mailState === "sent" ? "good" : "neutral"} />
        {row.hasSignedCopy ? <StatusBadge label="İmzalı kopya yüklendi" tone="good" /> : null}
      </View>
      {row.mailedAt ? <Text style={type.meta}>{`Gönderildi: ${formatDate(row.mailedAt, true)}`}</Text> : null}
      {row.reviewReasons.length > 0 ? <Notice tone="warning">{row.reviewReasons.join("\n")}</Notice> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        <Button label="Metni gör" variant="secondary" compact onPress={() => router.push(`/admin/document?id=${row.id}`)} />
        {row.status === "prepared" ? <Button label="PDF indir" variant="secondary" compact onPress={() => open("contributor-document", row.id, `${label}.pdf`)} /> : null}
      </View>
      {/* One mail button per person, on their first row; mail goes only on this press (D-285) */}
      {mailCount > 0 ? (
        <ActionButton
          action="admin.mailContributorDocuments"
          fields={{ userId: row.userId }}
          label={`Belgelerini mail gönder (${mailCount})`}
          confirm={`${row.userName} adlı kullanıcıya henüz gönderilmemiş ${mailCount} hazır belge PDF ekiyle e-postayla gönderilecek.`}
        />
      ) : null}
      {/* For the member who signed but could not upload (D-303); the panel refuses a document that takes none */}
      {row.status === "prepared" && !row.hasSignedCopy ? (
        <Expander title="Kişi adına yükle">
          <UploadForm action="admin.uploadSignedContractForMember" fields={{ documentId: row.id }} types={["application/pdf"]} maxMb={MAX_SIGNED_MB} label="Kişinin imzaladığı PDF" />
        </Expander>
      ) : null}
    </Card>
  );
}

function SignedCard({ row, meId }: { row: Signed; meId: string | null }) {
  const own = row.memberId === meId;
  return (
    <Card style={{ gap: space.sm }}>
      <Text style={type.heading}>{row.memberName}</Text>
      <Text style={type.small}>
        {`${row.isContract ? `Genel sözleşme · v${row.version}` : `Ruhsat formu · ${row.articleTitle ?? "—"}`}${row.isCurrentVersion ? "" : " (eski sürüm)"} · ${statusLabel(row.memberRole)}`}
      </Text>
      <Text style={type.meta}>{`Yükleme: ${formatDate(row.uploadedAt, true)}`}</Text>
      <StatusBadge status={row.status} label={(row.isContract ? CONTRACT_STATUS : LICENCE_STATUS)[row.status]} />
      {row.reviewedAt ? <Text style={type.meta}>{`${row.reviewerName ?? "—"} · ${formatDate(row.reviewedAt, true)}`}</Text> : null}
      {row.rejectionReason ? <Text style={type.small}>{`Neden: ${row.rejectionReason}`}</Text> : null}
      <Button label="PDF'yi aç / indir" variant="secondary" compact onPress={() => open("media", row.fileMediaId, `imzali-${row.memberName}.pdf`)} />
      {row.status === "pending" && !own ? (
        <>
          <ActionButton
            action="admin.approveSignedContract"
            fields={{ id: row.id }}
            label="Doğrula"
            variant="primary"
            confirm="Bu PDF'yi kontrol ettiniz ve imzalı sözleşme olarak doğruluyorsunuz."
          />
          <Expander title="Reddet">
            <ActionForm
              action="admin.rejectSignedContract"
              hidden={{ id: row.id }}
              fields={[{ name: "reason", label: "Ret nedeni (üye görür)", kind: "multiline", required: true, max: 1000 }]}
              submitLabel="Reddet"
              danger
              confirm="İmzalı kopya reddedilecek; üye nedeni görüp yeni dosya yükleyebilir."
            />
          </Expander>
        </>
      ) : null}
      {/* A verification can be taken back to review (D-378) */}
      {row.status === "approved" && !own ? (
        <Expander title="Doğrulamayı geri al">
          <ActionForm
            action="admin.revertSignedContractVerification"
            hidden={{ id: row.id }}
            fields={[
              {
                name: "reason",
                label: "Neden (işlem kaydına yazılır)",
                kind: "multiline",
                required: true,
                max: 1000,
                hint: "Kayıt yeniden “inceleniyor” olur; sonra doğrulayın ya da reddedin. Rol ve yazar durumu değişmez.",
              },
            ]}
            submitLabel="Doğrulamayı geri al"
            danger
            confirm="Doğrulama geri alınacak; kayıt yeniden incelenir."
          />
        </Expander>
      ) : null}
    </Card>
  );
}
