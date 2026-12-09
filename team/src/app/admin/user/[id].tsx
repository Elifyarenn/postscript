/**
 * Kullanıcı (admin): one account's card with every step the web page offers —
 * marks, issue and area grants, writer areas, editor duties, the writer
 * application, role and status, ban, birth date, deletion, sessions, the
 * contributor documents and the data export.
 */
import { openInApp } from "@/lib/browser";
import { useState } from "react";
import { Alert, Linking, Text, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Body, Button, Card, Checkbox, Notice } from "@/components/ui";
import {
  ActionButton,
  ActionFeedback,
  ActionForm,
  Choice,
  KeyValue,
  Section,
  StatusBadge,
  TextBlock,
  ViewScreen,
  formatDate,
  messageOf,
} from "@/components/kit";
import { useTeamAction, useView } from "@/lib/team";
import { openPanelFile } from "@/lib/files";
import { SITE_ORIGIN } from "@/lib/config";
import type { Application } from "@/app/editor/applications";
import { roleBadges } from "@/app/admin/users";
import { colors, space, type } from "@/theme";

type Account = {
  id: string;
  email: string;
  displayName: string;
  username: string | null;
  penName: string | null;
  penNameSlug: string | null;
  phone: string | null;
  role: "user" | "writer" | "editor" | "admin";
  writerStatus: string | null;
  editorStatus: string | null;
  writerArea: string | null;
  writerArea2: string | null;
  isMainEditor: boolean;
  isIllustrator: boolean;
  isAuthorized: boolean;
  isBanned: boolean;
  bannedReason: string | null;
  emailVerifiedAt: string | null;
  birthDate: string | null;
  kvkkConsentAt: string | null;
  kvkkConsentVersion: number | null;
  createdAt: string;
};

export type AdminApplication = Application & {
  applicantId: string;
  sampleMediaId: string | null;
  adminName: string | null;
  adminReviewedAt: string | null;
  signedAt: string | null;
};

type Area = { id: string; name: string; quota: number; isActive: boolean; sortOrder: number; currentCount: number; full: boolean };
type IssueRef = { id: string; number: number; title: string | null };

type AdminUser = {
  user: Account;
  twoFactorEnabled: boolean;
  age: number | null;
  hybrid: boolean;
  readiness: { eligible: boolean; problems: string[]; messages: string[] };
  eligibilityRules?: { id: string; label: string }[];
  roleHistory?: { id: string; oldRole: string; newRole: string; note: string | null; createdAt: string; changedByName: string | null }[];
  pipeline: { latest: AdminApplication | null; earlierCount: number };
  overview: { articleCount: number; publishedCount: number; editorAreas: string[]; applicationStatus: string | null };
  areas: Area[];
  editorDuties: { slot: number; areaId: string }[];
  editorAreas: { id: string; name: string; isActive: boolean; holderEditorId: string | null; holderEditorName: string | null }[];
  issueGrants: { id: string; issueId: string; issueNumber: number; issueTitle: string | null; createdAt: string }[];
  grantableIssues: IssueRef[];
  takesTemporaryAreas: boolean;
  areaGrants: { id: string; issueNumber: number; issueTitle: string | null; areaName: string; createdAt: string }[];
  areaIssues: IssueRef[];
  temporaryAreaChoices: Area[];
  contractPreview: { markdown: string; hash: string } | { error: string } | null;
};

// The checklist rows of panel/src/lib/writer-eligibility.ts, in its order (D-366)
const RULES: { id: string; label: string }[] = [
  { id: "email_not_verified", label: "E-posta adresi doğrulanmış" },
  { id: "birth_date_missing", label: "Doğum tarihi girilmiş" },
  { id: "under_age", label: "18 yaşını doldurmuş" },
  { id: "kvkk_not_accepted", label: "KVKK aydınlatma metni onaylanmış" },
  { id: "banned", label: "Yasaklı değil" },
];

const ROLE_OPTIONS = [
  { value: "user", label: "user · Kullanıcı" },
  { value: "writer", label: "writer · Yazar" },
  { value: "editor", label: "editor · Editör" },
  { value: "admin", label: "admin · Yönetici" },
];

function issueLabel(issue: { number: number; title: string | null }): string {
  return `Sayı ${issue.number} · ${issue.title || "(başlıksız)"}`;
}

function waNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) return `90${digits.slice(1)}`;
  return digits.length === 10 ? `90${digits}` : digits;
}

export default function AdminUserScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useView<AdminUser>("admin.user", { id });
  return (
    <>
      <Stack.Screen options={{ title: "Kullanıcı" }} />
      <ViewScreen query={query}>{(data) => <UserCard data={data} />}</ViewScreen>
    </>
  );
}

function UserCard({ data }: { data: AdminUser }) {
  const router = useRouter();
  const target = data.user;
  const userId = target.id;
  const writes = target.writerStatus !== null && target.role !== "user";

  return (
    <>
      <Card style={{ gap: space.sm }}>
        <Text style={type.display}>{target.displayName}</Text>
        <Text style={type.meta}>{target.email}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
          {roleBadges(target).map((badge) => (
            <StatusBadge key={badge} status={badge} tone="neutral" />
          ))}
          {target.role !== "editor" && target.writerStatus ? <StatusBadge status={target.writerStatus} /> : null}
          {target.isIllustrator && target.role !== "user" ? <StatusBadge status="illustrator" tone="neutral" /> : null}
          {target.isAuthorized ? <StatusBadge status="authorized" tone="neutral" /> : null}
        </View>
      </Card>

      <Details data={data} />

      <Section title="Tasarımcı">
        <Card style={{ gap: space.sm }}>
          <Body muted>
            Tasarımcı (çizer dahil), dergiye görsel üreten hesaptır. Ayrı bir rol değildir: hesabın rolü değişmez, bu yüzden bir yazar aynı zamanda tasarımcı olabilir. İşaret kendi başına hiçbir panele giriş vermez; yalnızca Tasarımcılar listesinde ve Hakkında sayfasında görünür.
          </Body>
          <Body>{`Şu an: ${target.isIllustrator ? "Tasarımcı olarak işaretli." : "Tasarımcı değil."}`}</Body>
          <ActionButton
            action="admin.setIllustrator"
            fields={{ userId, illustrator: target.isIllustrator ? "hayir" : "evet" }}
            label={target.isIllustrator ? "Tasarımcı işaretini kaldır" : "Tasarımcı olarak işaretle"}
          />
        </Card>
      </Section>

      <Section title="Yetkili">
        <Card style={{ gap: space.sm }}>
          <Body muted>
            Dergi adına yetkili hesabı işaretler. Tasarımcı işareti gibi ayrı bir rol değildir: hesabın rolü değişmez, hiçbir panele giriş vermez ve içerik üzerinde yetki tanımaz. İşaretli hesap Yetkililer listesinde ve ekipte görünür.
          </Body>
          <Body>{`Şu an: ${target.isAuthorized ? "Yetkili olarak işaretli." : "Yetkili değil."}`}</Body>
          <ActionButton
            action="admin.setAuthorized"
            fields={{ userId, authorized: target.isAuthorized ? "hayir" : "evet" }}
            label={target.isAuthorized ? "Yetkili işaretini kaldır" : "Yetkili olarak işaretle"}
          />
        </Card>
      </Section>

      {writes ? (
        <Section title="Sayıya yazı gönderme izni">
          <Card style={{ gap: space.sm }}>
            <Body muted>
              Yeni yazıya kapalı bir sayıyı (yalnızca adminlere açık çalışma sayısı ya da planlaması bitmiş sayı) yalnızca bu yazara açar. İzin verildiği anda yazara e-posta gider. Dönemi olan sayılarda izin verilmez; orada konu ve yazı kabul dönemleri geçerlidir.
            </Body>
            {data.issueGrants.map((grant) => (
              <View key={grant.id} style={{ gap: space.xs }}>
                <Body>{`${issueLabel({ number: grant.issueNumber, title: grant.issueTitle })} · ${formatDate(grant.createdAt, true)}`}</Body>
                <ActionButton
                  action="admin.revokeIssueSubmission"
                  fields={{ grantId: grant.id, userId }}
                  label="İzni geri al"
                  variant="ghost"
                  compact
                  confirm="Bu sayı için yazı gönderme izni geri alınsın mı? Başlatılmış yazılar yerinde kalır."
                />
              </View>
            ))}
            {data.grantableIssues.length === 0 ? (
              <Body muted>İzin verilebilecek başka sayı yok.</Body>
            ) : (
              <ActionForm
                action="admin.grantIssueSubmission"
                hidden={{ userId }}
                fields={[{ name: "issueId", label: "Sayı", kind: "choice", required: true, options: data.grantableIssues.map((issue) => ({ value: issue.id, label: issueLabel(issue) })) }]}
                submitLabel="İzin ver ve e-posta gönder"
                confirm="Yazara bu sayı için yazı gönderme izni verilir ve e-posta gider."
                resetOnDone
              />
            )}
          </Card>
        </Section>
      ) : null}

      {data.takesTemporaryAreas ? (
        <Section title="Geçici alan (sayıya özel)">
          <Card style={{ gap: space.sm }}>
            <Body muted>
              Yazara, kendi alanı olmayan bir alanı yalnızca seçtiğiniz sayı için verir. Yazar o sayıda bu alanda konu önerebilir ve yazı yazabilir; başka sayılarda göremez. Kendi alanları ve alan kotası değişmez. Verildiği anda yazara e-posta gider.
            </Body>
            {data.areaGrants.map((grant) => (
              <View key={grant.id} style={{ gap: space.xs }}>
                <Body>{`${issueLabel({ number: grant.issueNumber, title: grant.issueTitle })} — ${grant.areaName} · ${formatDate(grant.createdAt, true)}`}</Body>
                <ActionButton
                  action="admin.revokeIssueArea"
                  fields={{ grantId: grant.id, userId }}
                  label="Geri al"
                  variant="ghost"
                  compact
                  confirm="Bu geçici alan geri alınsın mı? O alanda açılmış konu ve yazılar yerinde kalır."
                />
              </View>
            ))}
            {data.areaIssues.length === 0 || data.temporaryAreaChoices.length === 0 ? (
              <Body muted>Geçici alan verilebilecek sayı ya da alan yok.</Body>
            ) : (
              <ActionForm
                action="admin.grantIssueArea"
                hidden={{ userId }}
                fields={[
                  { name: "issueId", label: "Sayı", kind: "choice", required: true, options: data.areaIssues.map((issue) => ({ value: issue.id, label: issueLabel(issue) })) },
                  { name: "areaId", label: "Alan", kind: "choice", required: true, options: data.temporaryAreaChoices.map((area) => ({ value: area.id, label: area.name })) },
                ]}
                submitLabel="Geçici alanı ver ve e-posta gönder"
                confirm="Yazara bu sayı için geçici alan verilir ve e-posta gider."
                resetOnDone
              />
            )}
          </Card>
        </Section>
      ) : null}

      {target.role === "writer" ? <WriterAreasForm data={data} /> : null}
      {target.role === "editor" ? <EditorDutiesForm data={data} /> : null}

      {target.isBanned ? <Notice tone="danger" title="Bu hesap yasaklı">{`Gerekçe: ${target.bannedReason ?? "—"}`}</Notice> : null}

      {target.role === "user" || data.pipeline.latest ? <Pipeline data={data} /> : null}

      {data.contractPreview ? (
        <Section title="Sözleşme önizlemesi">
          <Body muted>Bu kullanıcının verileriyle doldurulmuş hâli. Önizleme kaydedilmez.</Body>
          {"error" in data.contractPreview ? (
            <Notice tone="danger">{data.contractPreview.error}</Notice>
          ) : (
            <>
              <Text selectable style={type.meta}>
                {data.contractPreview.hash}
              </Text>
              <TextBlock text={data.contractPreview.markdown} />
            </>
          )}
        </Section>
      ) : null}

      <Section title="Rol ve durum">
        <Card style={{ gap: space.md }}>
          <ActionForm
            action="admin.changeRole"
            hidden={{ userId }}
            initial={{ role: target.role }}
            fields={[
              { name: "role", label: "Rol", kind: "choice", required: true, options: ROLE_OPTIONS },
              { name: "note", label: "Not", kind: "text" },
            ]}
            submitLabel="Rolü değiştir"
            confirm="Hesabın rolü değişir; panel erişimi buna göre açılır ya da kapanır. Değişiklik rol geçmişine yazılır."
          />
        </Card>
        {target.role === "writer" ? (
          <Card style={{ gap: space.md }}>
            <ActionForm
              action="admin.setWriterStatus"
              hidden={{ userId }}
              initial={{ writerStatus: target.writerStatus ?? "pending_agreement" }}
              fields={[
                {
                  name: "writerStatus",
                  label: "Yazar durumu",
                  kind: "choice",
                  required: true,
                  options: [
                    { value: "pending_agreement", label: "Sözleşme bekliyor" },
                    { value: "active", label: "Aktif" },
                    { value: "suspended", label: "Donduruldu" },
                  ],
                },
              ]}
              submitLabel="Yazar durumunu değiştir"
              confirm="Yazarın durumu değişir; dondurulan yazar panelde yazı yazamaz."
            />
          </Card>
        ) : null}
        {target.role === "editor" ? (
          <Card style={{ gap: space.md }}>
            <Body muted>Dondurulan editör rolünü ve kayıtlarını korur; yalnızca paneli kapanır.</Body>
            <ActionForm
              action="admin.setEditorStatus"
              hidden={{ userId }}
              initial={{ editorStatus: target.editorStatus ?? "active" }}
              fields={[
                {
                  name: "editorStatus",
                  label: "Editör durumu",
                  kind: "choice",
                  required: true,
                  options: [
                    { value: "active", label: "Aktif" },
                    { value: "suspended", label: "Donduruldu" },
                  ],
                },
              ]}
              submitLabel="Editör durumunu değiştir"
              confirm="Editörün durumu değişir; dondurulan editörün paneli kapanır."
            />
          </Card>
        ) : null}
      </Section>

      <Section title="Hesap işlemleri">
        <Card style={{ gap: space.md }}>
          {target.isBanned ? (
            <ActionForm action="admin.setBanned" hidden={{ userId }} fields={[]} submitLabel="Yasağı kaldır" confirm="Hesabın yasağı kaldırılır." />
          ) : (
            <ActionForm
              action="admin.setBanned"
              hidden={{ userId, banned: true }}
              fields={[{ name: "reason", label: "Gerekçe (yasaklamada zorunludur)", kind: "text", required: true }]}
              submitLabel="Yasakla"
              danger
              confirm="Hesap yasaklanır ve oturumları kapanır."
            />
          )}
        </Card>
        <Card style={{ gap: space.md }}>
          <ActionForm
            action="admin.setBirthDate"
            hidden={{ userId }}
            initial={{ birthDate: target.birthDate ?? "" }}
            fields={[{ name: "birthDate", label: "Doğum tarihi", kind: "date", required: true, hint: "Kullanıcı kendi tarihini değiştiremez; bu alan yalnızca yöneticide." }]}
            submitLabel="Doğum tarihini güncelle"
          />
        </Card>
        <Card style={{ gap: space.md }}>
          <ActionForm
            action="admin.deleteUser"
            hidden={{ userId }}
            fields={[
              { name: "reason", label: "Gerekçe", kind: "text", required: true, max: 500, hint: "Kişisel veriler anonimleştirilir; imzalı hak devri kayıtları hukuki dayanak gereği saklanır." },
              { name: "confirm", label: "Bu hesabı kalıcı olarak siliyorum; tüm oturumları kapatılacak.", kind: "checkbox" },
            ]}
            submitLabel="Kullanıcıyı sil"
            danger
            confirm="Hesap kalıcı olarak silinir (anonimleştirilir). Bu geri alınamaz."
            onDone={() => router.replace("/admin/users")}
          />
        </Card>
        <Card style={{ gap: space.md }}>
          <ActionButton
            action="admin.revokeUserSessions"
            fields={{ userId }}
            label="Tüm oturumlarını kapat"
            confirm="Bu kullanıcının tüm oturumları kapatılacak. Devam edilsin mi?"
          />
        </Card>
      </Section>

      <Section title="Katkı belgeleri">
        <Card style={{ gap: space.md }}>
          <Body muted>Hazırlanmış sözleşme ve ruhsat belgelerini bu kişiye PDF olarak e-postayla gönderir; imzalı kopyası bekleniyorsa yükleme hatırlatması kuyruğa alınır.</Body>
          <ActionButton
            action="admin.mailContributorDocuments"
            fields={{ userId }}
            label="Belgeleri e-postayla gönder"
            confirm="Bu kişinin hazır belgeleri PDF olarak e-posta kuyruğuna alınır."
          />
          <ActionButton
            action="admin.queueUploadReminders"
            fields={{ userId }}
            label="Yükleme hatırlatması kuyruğa al"
            confirm="Bu kişiye imzalı kopya yükleme hatırlatması kuyruğa alınır."
          />
        </Card>
      </Section>

      <ExportData userId={userId} />
      <RoleHistory rows={data.roleHistory ?? []} />
    </>
  );
}

function Details({ data }: { data: AdminUser }) {
  const target = data.user;
  const profilePath = target.penName && target.penNameSlug ? `/magazine/authors/${target.penNameSlug}` : target.username ? `/social/u/${target.username}` : null;
  const writerSide = target.role === "writer" || data.hybrid;
  return (
    <Section title="Kayıt bilgileri">
      <Card style={{ gap: 2 }}>
        <KeyValue label="E-posta" value={target.email} />
        <KeyValue
          label="Profil"
          value={
            profilePath ? (
              <Text style={[type.body, { color: colors.accent, textDecorationLine: "underline" }]} accessibilityRole="link" onPress={() => void openInApp(`${SITE_ORIGIN}${profilePath}`)}>
                {target.penName && target.penNameSlug ? target.penName : `@${target.username}`}
              </Text>
            ) : (
              "Yok"
            )
          }
        />
        <KeyValue label="Kullanıcı adı" value={target.username ? `@${target.username}` : "—"} />
        <KeyValue label="E-posta doğrulama" value={target.emailVerifiedAt ? formatDate(target.emailVerifiedAt, true) : "Doğrulanmadı"} />
        <KeyValue label="Telefon" value={target.phone ?? "—"} />
        <KeyValue label="Doğum tarihi" value={target.birthDate ? `${formatDate(target.birthDate)}${data.age !== null ? ` (${data.age} yaş)` : ""}` : "—"} />
        {target.role === "user" ? (
          <>
            <KeyValue label="KVKK onayı" value={target.kvkkConsentAt ? `v${target.kvkkConsentVersion ?? "?"} · ${formatDate(target.kvkkConsentAt, true)}` : "—"} />
            <KeyValue label="Yazar başvurusu" value={data.overview.applicationStatus ? <StatusBadge status={data.overview.applicationStatus} /> : "Yok"} />
          </>
        ) : null}
        {writerSide ? (
          <>
            <KeyValue label="Mahlas" value={target.penName ?? "—"} />
            <KeyValue label="Alan" value={target.writerArea ?? "—"} />
            <KeyValue label="2. alan" value={target.writerArea2 ?? "—"} />
            <KeyValue label="Yazılar" value={`${data.overview.articleCount} (${data.overview.publishedCount} yayında)`} />
          </>
        ) : null}
        {target.role === "editor" ? (
          <>
            <KeyValue label="Sorumlu alanlar" value={data.overview.editorAreas.length > 0 ? data.overview.editorAreas.join(" · ") : "—"} />
            <KeyValue label="Ana editör" value={target.isMainEditor ? "Evet" : "Hayır"} />
          </>
        ) : null}
        {target.role === "editor" || target.role === "admin" ? (
          <KeyValue label="İki adımlı doğrulama" value={data.twoFactorEnabled ? "Açık" : "Kapalı — kurulana kadar panele giremez"} />
        ) : null}
        <KeyValue label="Kayıt" value={formatDate(target.createdAt, true)} />
        {target.phone ? (
          <View style={{ flexDirection: "row", gap: space.sm, marginTop: space.sm }}>
            <Button label="Ara" variant="secondary" compact onPress={() => void Linking.openURL(`tel:${target.phone}`)} />
            <Button label="WhatsApp" variant="secondary" compact onPress={() => void Linking.openURL(`https://wa.me/${waNumber(target.phone!)}`)} />
          </View>
        ) : null}
      </Card>
    </Section>
  );
}

/** Yazar alanları: a select may be left on "Yok", so this form keeps its own choices. */
function WriterAreasForm({ data }: { data: AdminUser }) {
  const { run, pending, error, message } = useTeamAction("admin.setWriterAreas");
  const [area, setArea] = useState(data.user.writerArea ?? "");
  const [area2, setArea2] = useState(data.user.writerArea2 ?? "");
  const options = [{ value: "", label: "Yok" }, ...data.areas.map((item) => ({ value: item.name, label: `${item.name} (${item.currentCount}/${item.quota})` }))];
  return (
    <Section title="Yazar alanları">
      <Card style={{ gap: space.md }}>
        <Body muted>Yalnızca yönetici değiştirebilir; yazar kendi alanlarını kendisi düzenleyemez. Bir yazar en fazla iki alanda yer alır ve dolu bir alan seçilemez.</Body>
        <Choice label="1. alan" options={options} value={area} onChange={setArea} />
        <Choice label="2. alan (boş bırakılırsa yazar tek alanda kalır)" options={options} value={area2} onChange={setArea2} />
        <ActionFeedback error={error} message={message} />
        <Button label="Alanları güncelle" variant="secondary" loading={pending} onPress={() => void run({ userId: data.user.id, area, area2 })} />
      </Card>
    </Section>
  );
}

function EditorDutiesForm({ data }: { data: AdminUser }) {
  const target = data.user;
  const duties = useTeamAction("admin.setEditorDuties");
  const slotArea = (slot: number) => data.editorDuties.find((duty) => duty.slot === slot)?.areaId ?? "";
  const [slots, setSlots] = useState<[string, string, string]>([slotArea(1), slotArea(2), slotArea(3)]);
  const [isMainEditor, setIsMainEditor] = useState(target.isMainEditor);
  // An area another editor holds cannot be chosen; the web disables it, here it is left out
  const options = [
    { value: "", label: "Yok" },
    ...data.editorAreas
      .filter((area) => area.holderEditorId === null || area.holderEditorId === target.id)
      .map((area) => ({ value: area.id, label: `${area.name}${area.holderEditorName ? ` (${area.holderEditorName})` : area.isActive ? "" : " — devre dışı"}` })),
  ];
  const taken = data.editorAreas.filter((area) => area.holderEditorId !== null && area.holderEditorId !== target.id);
  const setSlot = (index: 0 | 1 | 2, value: string) => setSlots((current) => current.map((item, i) => (i === index ? value : item)) as [string, string, string]);

  return (
    <Section title="Editör görevleri">
      <Card style={{ gap: space.md }}>
        <Body muted>
          Bir editör en fazla üç alandan sorumlu olabilir (1., 2. ve 3. alan); bir alanın yalnızca bir editörü olur. Başka bir editörün sahiplendiği alan seçilemez. Ana editör tüm kategorileri okur ve ikinci onay aşamasını yürütür.
        </Body>
        {taken.length > 0 ? <Body muted>{`Başka editörde: ${taken.map((area) => `${area.name} (${area.holderEditorName ?? "?"})`).join(", ")}`}</Body> : null}
        <Choice label="1. alan" options={options} value={slots[0]} onChange={(value) => setSlot(0, value)} />
        <Choice label="2. alan (isteğe bağlı)" options={options} value={slots[1]} onChange={(value) => setSlot(1, value)} />
        <Choice label="3. alan (isteğe bağlı)" options={options} value={slots[2]} onChange={(value) => setSlot(2, value)} />
        <Checkbox label="Ana editör — tüm kategorileri okur, kategori editöründen gelen yazıyı onaylar." checked={isMainEditor} onChange={setIsMainEditor} />
        <ActionFeedback error={duties.error} message={duties.message} />
        <Button
          label="Görevleri güncelle"
          variant="secondary"
          loading={duties.pending}
          onPress={() => void duties.run({ userId: target.id, areaId: slots[0], areaId2: slots[1], areaId3: slots[2], isMainEditor })}
        />
      </Card>
      <Card style={{ gap: space.md }}>
        <Body>{`Aynı zamanda yazar — unvanı "Editor & Yazar" olur ve panel anahtarıyla iki panel arasında geçiş yapabilir. Şu an: ${data.hybrid ? "Editor & Yazar" : "yalnızca editör"}.`}</Body>
        <ActionButton
          action="admin.setHybridWriterRole"
          fields={{ userId: target.id, enabled: !data.hybrid }}
          label={data.hybrid ? "Yazarlığı kaldır" : "Yazar yap"}
          variant={data.hybrid ? "secondary" : "primary"}
          confirm={data.hybrid ? "Editörün yazarlığı kaldırılır." : "Editör aynı zamanda yazar olur."}
        />
      </Card>
    </Section>
  );
}

type StageState = "done" | "current" | "rejected" | "waiting";
const STAGE_MARK: Record<StageState, string> = { done: "✓", current: "•", rejected: "✗", waiting: "○" };

/** The four steps of the writer application (D-374), read off one row. */
function stagesOf(app: AdminApplication): { title: string; state: StageState; detail: string }[] {
  const { status } = app;
  const editorDecided = status !== "submitted";
  const adminDecided = ["admin_approved", "admin_rejected", "signed"].includes(status);
  const decidedBy = (name: string | null, at: string | null) => `${name ?? "—"} · ${at ? formatDate(at, true) : "—"}`;
  const note = (shown: boolean) => (shown && app.reviewNote ? `\n${app.reviewNote}` : "");
  return [
    {
      title: "Başvuru",
      state: "done",
      detail: `${formatDate(app.submittedAt, true)} · ${app.sampleMediaId ? "Örnek eser eklendi" : "Örnek eser eklenmedi"}${app.note ? `\n${app.note}` : ""}`,
    },
    {
      title: "Editör incelemesi",
      state: !editorDecided ? "current" : status === "editor_rejected" ? "rejected" : "done",
      detail: !editorDecided
        ? "İnceleme bekliyor"
        : `${status === "editor_rejected" ? "Reddedildi" : "Onaylandı"} · ${decidedBy(app.editorName, app.editorReviewedAt)}${note(!adminDecided)}`,
    },
    {
      title: "Yönetim onayı",
      state: status === "editor_approved" ? "current" : status === "admin_rejected" ? "rejected" : adminDecided ? "done" : "waiting",
      detail: !adminDecided
        ? status === "editor_approved"
          ? "Onay bekliyor"
          : "—"
        : `${status === "admin_rejected" ? "Reddedildi" : "Onaylandı, sözleşme tanımlandı"} · ${decidedBy(app.adminName, app.adminReviewedAt)}${note(true)}`,
    },
    {
      title: "İmzalı sözleşme",
      state: status === "signed" ? "done" : status === "admin_approved" ? "current" : "waiting",
      detail:
        status === "signed"
          ? `Doğrulandı, hesap yazar oldu · ${app.signedAt ? formatDate(app.signedAt, true) : "—"}`
          : status === "admin_approved"
            ? "Başvuru sahibinin imzalı sözleşmesi bekleniyor; Sözleşmeler sayfasında doğrulanınca hesap yazar olur."
            : "—",
    },
  ];
}

const ENGAGEMENT_LABELS: Record<string, string> = { long_term: "Uzun süreli", one_time: "Tek seferlik" };

function Pipeline({ data }: { data: AdminUser }) {
  const latest = data.pipeline.latest;
  const editorStage = latest?.status === "submitted";
  return (
    <Section title="Yazarlık süreci">
      <Card style={{ gap: space.md }}>
        <Body muted>Yazarlık başvuruyla olur: editör incelemesi, yönetim onayı, ardından başvuru sahibinin imzalı sözleşmesi. Sözleşme doğrulanınca hesap yazar rolüne geçer.</Body>
        {latest ? (
          <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, alignItems: "center" }}>
              <StatusBadge status={latest.status} />
              {data.pipeline.earlierCount > 0 ? <Text style={type.meta}>{`Önceki başvuru: ${data.pipeline.earlierCount}`}</Text> : null}
            </View>
            {latest.engagement ? <KeyValue label="Yazarlık türü" value={ENGAGEMENT_LABELS[latest.engagement] ?? latest.engagement} /> : null}
            {latest.interestAreas?.length ? <KeyValue label="Kategoriler" value={latest.interestAreas.join(" · ")} /> : null}
            {latest.engagement && latest.applicantPhone ? <KeyValue label="İletişim numarası" value={latest.applicantPhone} /> : null}
            {latest.hasExperience !== null ? <KeyValue label="Deneyim" value={latest.hasExperience ? (latest.experience ?? "Var") : "Yok"} /> : null}
            {stagesOf(latest).map((stage) => (
              <View key={stage.title} style={{ flexDirection: "row", gap: space.sm }}>
                <Text style={[type.heading, { width: 18, color: stage.state === "rejected" ? colors.danger : stage.state === "waiting" ? colors.muted : colors.accent }]}>
                  {STAGE_MARK[stage.state]}
                </Text>
                <View style={{ flex: 1 }}>
                  <Text style={[type.heading, stage.state === "waiting" && { color: colors.muted }]}>{stage.title}</Text>
                  <Text style={type.small}>{stage.detail}</Text>
                </View>
              </View>
            ))}
            {latest.sampleMediaId ? (
              <Button
                label="Örnek eseri indir"
                variant="ghost"
                compact
                onPress={() => openPanelFile("media", latest.sampleMediaId!, "ornek-eser").catch((caught: unknown) => alertFail(caught))}
              />
            ) : null}
            {latest.status === "submitted" || latest.status === "editor_approved" ? (
              <>
                <ActionForm
                  action={editorStage ? "editor.editorApproveApplication" : "admin.adminApproveApplication"}
                  hidden={{ applicationId: latest.id }}
                  fields={[{ name: "note", label: "Not (isteğe bağlı)", kind: "text", max: 1000 }]}
                  submitLabel={editorStage ? "Editör incelemesini onayla" : "Onayla ve sözleşme tanımla"}
                  confirm={editorStage ? "Başvuru yönetim onayına geçer." : "Başvuru onaylanır; yazar sözleşmesi tanımlanır ve başvuru sahibi imzaya davet edilir."}
                />
                <ActionForm
                  action={editorStage ? "editor.editorRejectApplication" : "admin.adminRejectApplication"}
                  hidden={{ applicationId: latest.id }}
                  fields={[{ name: "note", label: "Ret gerekçesi (başvuru sahibine e-posta ile gider)", kind: "multiline", required: true, max: 1000 }]}
                  submitLabel="Reddet"
                  danger
                  confirm="Başvuru reddedilir ve başvurana bildirilir."
                />
              </>
            ) : null}
          </>
        ) : (
          <Body muted>Yazar başvurusu yok.</Body>
        )}
        {data.user.role === "user" ? (
          <View style={{ gap: space.xs }}>
            <Text style={type.heading}>Başvuru ön koşulları</Text>
            {(data.eligibilityRules ?? RULES).map((rule) => {
              const failed = data.readiness.problems.includes(rule.id);
              return (
                <Text key={rule.id} style={[type.body, { color: failed ? colors.danger : colors.ink }]}>
                  {`${failed ? "✗" : "✓"} ${rule.label}`}
                </Text>
              );
            })}
            {data.readiness.messages.length > 0 ? <Body muted>{`Eksikler: ${data.readiness.messages.join(" · ")}`}</Body> : null}
          </View>
        ) : null}
      </Card>
    </Section>
  );
}

function alertFail(error: unknown) {
  Alert.alert("Açılamadı", messageOf(error));
}

/** KVKK veri dökümü: the panel shows it as text rather than a download, so the app does too. */
function ExportData({ userId }: { userId: string }) {
  const { run, pending, error } = useTeamAction("admin.exportUserData");
  const [dump, setDump] = useState<string | null>(null);
  return (
    <Section title="Veri dökümü (KVKK)">
      <Card style={{ gap: space.md }}>
        <Body muted>Hesabın kişisel verilerini metin olarak gösterir; hiçbir şey cihaza kaydedilmez.</Body>
        <ActionFeedback error={error} message={null} />
        <Button
          label={dump ? "Yeniden oluştur" : "Verileri göster"}
          variant="secondary"
          loading={pending}
          onPress={async () => {
            const result = await run({ userId });
            if (result) setDump(result.result?.success ?? null);
          }}
        />
        {dump ? (
          <>
            <TextBlock text={dump} />
            <Button label="Gizle" variant="ghost" compact onPress={() => setDump(null)} />
          </>
        ) : null}
      </Card>
    </Section>
  );
}

/** Rol değişikliği geçmişi: append-only role_changes rows, newest first. */
function RoleHistory({ rows }: { rows: NonNullable<AdminUser["roleHistory"]> }) {
  return (
    <Section title="Rol değişikliği geçmişi">
      {rows.length === 0 ? <Body muted>Kayıt yok.</Body> : null}
      {rows.map((row) => (
        <Card key={row.id} style={{ gap: 2 }}>
          <Text style={type.name}>{`${row.oldRole} → ${row.newRole}`}</Text>
          <Text style={type.meta}>{`${row.changedByName ?? "Sistem"} · ${formatDate(row.createdAt, true)}`}</Text>
          {row.note ? <Body>{row.note}</Body> : null}
        </Card>
      ))}
    </Section>
  );
}
