/**
 * Topluluk yönetimi (D-090, D-179, D-180, D-185): the admins are the
 * community's moderators. Reports are answered within 24 hours (5651 s. K.
 * m. 9); a decision closes every open report on the same content. Removed
 * rows stay listed, marked, so the record of moderation stays visible.
 */
import { useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { Body, Card, Notice } from "@/components/ui";
import { ActionButton, ActionForm, Chips, KeyValue, Row, Section, StatusBadge, ViewScreen, formatDate } from "@/components/kit";
import { useView } from "@/lib/team";
import { space, type } from "@/theme";

type Tab = "overview" | "reports" | "posts" | "comments" | "communities" | "banned-words" | "anon";

const TABS: { value: Tab; label: string }[] = [
  { value: "overview", label: "Özet" },
  { value: "reports", label: "Bildirimler" },
  { value: "posts", label: "Gönderiler" },
  { value: "comments", label: "Yorumlar ve sohbet" },
  { value: "communities", label: "Topluluklar" },
  { value: "banned-words", label: "Yasaklı kelimeler" },
  { value: "anon", label: "Anonim kutu" },
];

const TARGET_LABELS: Record<string, string> = { post: "Gönderi", comment: "Yorum", direct_message: "Özel mesaj", anon_message: "Anonim mesaj", member: "Hesap" };
const CATEGORY_LABELS: Record<string, string> = {
  harassment: "Hakaret, tehdit veya taciz",
  hate: "Nefret söylemi veya ayrımcılık",
  personal_data: "Kişisel bilgilerin izinsiz paylaşımı",
  copyright: "Bir eserin izinsiz kullanımı",
  spam: "Reklam veya spam",
  illegal: "Suç teşkil eden içerik",
  impersonation: "Başkası adına davranma",
  other: "Diğer",
};

type Report = {
  id: string;
  targetType: string;
  category: string;
  reason: string | null;
  snapshot: string;
  status: string;
  createdAt: string;
  resolvedAt: string | null;
  resolutionNote: string | null;
  reporterName: string | null;
  reporterUsername: string | null;
  ownerName: string | null;
  ownerUsername: string | null;
  overdue: boolean;
  clock: { state: "ok" | "urgent" | "overdue"; label: string };
};
type Authored = { id: string; body: string; createdAt: string; deletedAt: string | null; authorName: string | null; authorUsername: string | null };
type Overview = { activity: { shared: number; removed: number }; bannedWords: number; communities: number; openCommunities: number; openReports: number; overdueReports: number; firstOpenReports: Report[]; unreadAnon: number };

/** The admin identifies the account, so the display name comes first here. */
function accountLabel(name: string | null, username: string | null): string {
  if (!name) return "Silinmiş kullanıcı";
  return username ? `${name} (@${username})` : name;
}

function isTab(value: string | undefined): value is Tab {
  return TABS.some((tab) => tab.value === value);
}

export default function CommunityAdminScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(isTab(params.tab) ? params.tab : "overview");
  const [anonView, setAnonView] = useState<"inbox" | "archive">("inbox");
  const query = useView<unknown>("admin.community", { tab, view: tab === "anon" && anonView === "archive" ? "archive" : null });
  return (
    <>
      <Stack.Screen options={{ title: tab === "overview" ? "Topluluk yönetimi" : (TABS.find((entry) => entry.value === tab)?.label ?? "Topluluk") }} />
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.md }}>
        <Chips options={TABS} value={tab} onChange={(next) => setTab(next ?? "overview")} />
      </View>
      <ViewScreen query={query}>
        {(data) => {
          // Each tab's payload has its own shape; the tab parts check theirs before drawing
          switch (tab) {
            case "reports":
              return <Reports data={data as { open: Report[]; closed: Report[] }} />;
            case "posts":
              return <Posts data={data as { posts: (Authored & { removedBy: string | null })[] }} />;
            case "comments":
              return <Comments data={data as { comments: (Authored & { articleTitle: string | null })[]; messages: Authored[] }} />;
            case "communities":
              return <Communities data={data as { communities: { id: string; name: string; slug: string; memberCount: number; archived: boolean }[] }} />;
            case "banned-words":
              return <BannedWords data={data as { words: { id: string; word: string; createdAt: string; deletedAt: string | null }[] }} />;
            case "anon":
              return <Anon data={data as { items: { id: string; body: string; createdAt: string; unread: boolean }[] }} view={anonView} onView={setAnonView} />;
            default:
              return <OverviewTab data={data as Overview} onTab={setTab} />;
          }
        }}
      </ViewScreen>
    </>
  );
}

function OverviewTab({ data, onTab }: { data: Overview; onTab: (tab: Tab) => void }) {
  if (!data || typeof data.openReports !== "number") return null;
  return (
    <>
      <Body muted>Topluluğun yöneticileri adminlerdir: bildirimleri sonuçlandırır, gönderi kaldırır, toplulukları ve yasaklı kelimeleri yönetirler.</Body>
      {data.overdueReports > 0 ? (
        <Notice tone="danger" title="24 saati geçen içerik bildirimi var">{`${data.overdueReports} bildirim 5651 sayılı Kanun'un öngördüğü 24 saatlik cevap süresini aştı. Hemen inceleyin.`}</Notice>
      ) : null}
      <Tile
        value={data.openReports}
        label="Açık içerik bildirimi"
        note={data.overdueReports > 0 ? `${data.overdueReports} tanesi 24 saati geçti` : "24 saat içinde sonuçlandırılır"}
        onPress={() => onTab("reports")}
      />
      <Tile value={data.unreadAnon} label="Yeni anonim mesaj" note="Eğlence & Dedikodu için" onPress={() => onTab("anon")} />
      <Tile value={data.openCommunities} label="Açık topluluk" note={`${data.communities - data.openCommunities} arşivde`} onPress={() => onTab("communities")} />
      <Tile value={data.activity.shared} label="Son 7 günde gönderi" note={`${data.activity.removed} tanesi yönetici tarafından kaldırıldı`} onPress={() => onTab("posts")} />
      <Tile value={data.bannedWords} label="Yasaklı kelime kaydı (kaldırılanlar dahil)" note="Üye içeriğinde yıldızlanır" onPress={() => onTab("banned-words")} />
      <Tile value={null} label="Yorumlar ve sohbet" note="Yazı yorumları ve eski topluluk sohbetinin mesajları" onPress={() => onTab("comments")} />
      <Section title="Sırada bekleyen bildirimler">
        {data.firstOpenReports.length === 0 ? <Body muted>Açık bildirim yok.</Body> : null}
        {data.firstOpenReports.map((report) => (
          <Card key={report.id} style={{ gap: space.xs }}>
            <Text style={type.meta}>
              {`${TARGET_LABELS[report.targetType] ?? report.targetType} · ${CATEGORY_LABELS[report.category] ?? report.category} · ${formatDate(report.createdAt, true)}`}
            </Text>
            {report.overdue ? <StatusBadge label="24 saat geçti" tone="bad" /> : null}
            <Text numberOfLines={2} style={type.body}>
              {report.snapshot}
            </Text>
          </Card>
        ))}
        {data.openReports > 0 ? <Row title="Tüm bildirimler" onPress={() => onTab("reports")} /> : null}
      </Section>
    </>
  );
}

function Tile({ value, label, note, onPress }: { value: number | null; label: string; note: string; onPress: () => void }) {
  return (
    <Row title={value === null ? label : `${value} · ${label}`} subtitle={note} onPress={onPress} />
  );
}

function Reports({ data }: { data: { open: Report[]; closed: Report[] } }) {
  if (!Array.isArray(data?.open)) return null;
  const overdue = data.open.filter((report) => report.overdue).length;
  return (
    <>
      {overdue > 0 ? (
        <Notice tone="danger" title="24 saati geçen içerik bildirimi var">{`${overdue} bildirim 5651 sayılı Kanun'un öngördüğü 24 saatlik cevap süresini aştı.`}</Notice>
      ) : null}
      <Body muted>
        Üyelerin “Bildir” ile gönderdiği şikâyetler, en eskisi üstte. En geç 24 saat içinde sonuçlandırılmalı. Bir karar, aynı içerikle ilgili bütün açık bildirimleri kapatır ve bildirenlere sonucu bildirir.
      </Body>
      <Section title={`İçerik bildirimleri (${data.open.length} açık)`}>
        {data.open.length === 0 ? <Body muted>Açık bildirim yok.</Body> : null}
        {data.open.map((report) => (
          <Card key={report.id} style={{ gap: space.sm }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
              <StatusBadge label={TARGET_LABELS[report.targetType] ?? report.targetType} />
              <StatusBadge label={CATEGORY_LABELS[report.category] ?? report.category} />
              <StatusBadge label={report.clock.label} tone={report.clock.state === "overdue" ? "bad" : report.clock.state === "urgent" ? "warn" : "neutral"} />
            </View>
            <Text style={type.meta}>{formatDate(report.createdAt, true)}</Text>
            <Text selectable style={type.body}>
              {report.snapshot}
            </Text>
            {report.reason ? <Text style={type.small}>{`Açıklama: ${report.reason}`}</Text> : null}
            <Text style={type.small}>{`İçerik sahibi: ${accountLabel(report.ownerName, report.ownerUsername)} · Bildiren: ${accountLabel(report.reporterName, report.reporterUsername)}`}</Text>
            <ActionForm
              action="community.resolveReport"
              hidden={{ reportId: report.id }}
              initial={{ decision: "dismiss" }}
              fields={[
                {
                  name: "decision",
                  label: "Karar",
                  kind: "choice",
                  required: true,
                  // An account is not removed from here, only its content
                  options: [...(report.targetType !== "member" ? [{ value: "remove", label: "İçeriği kaldır" }] : []), { value: "dismiss", label: "Kurallara aykırı değil" }],
                },
                { name: "note", label: "Not (isteğe bağlı)", max: 1000 },
              ]}
              submitLabel="Sonuçlandır"
              confirm="Karar bu içerikle ilgili bütün açık bildirimleri kapatır ve bildirenlere sonucu bildirir."
            />
          </Card>
        ))}
      </Section>
      {data.closed.length > 0 ? (
        <Section title="Son sonuçlandırılanlar">
          {data.closed.map((report) => (
            <Card key={report.id} style={{ gap: space.xs }}>
              <Text style={type.meta}>{`${TARGET_LABELS[report.targetType] ?? report.targetType} · ${formatDate(report.resolvedAt, true)}`}</Text>
              <Text numberOfLines={3} style={type.small}>
                {report.snapshot}
              </Text>
              <StatusBadge label={report.status === "removed" ? "Kaldırıldı" : "Aykırı bulunmadı"} tone={report.status === "removed" ? "bad" : "neutral"} />
              {report.resolutionNote ? <Text style={type.small}>{report.resolutionNote}</Text> : null}
            </Card>
          ))}
        </Section>
      ) : null}
    </>
  );
}

function AuthoredCard({ row, extra, removed, children }: { row: Authored; extra?: string | null; removed: string | null; children?: ReactNode }) {
  return (
    <Card style={{ gap: space.xs }}>
      <Text selectable numberOfLines={6} style={type.body}>
        {row.body}
      </Text>
      <Text style={type.meta}>{`${accountLabel(row.authorName, row.authorUsername)}${extra ? ` · ${extra}` : ""} · ${formatDate(row.createdAt, true)}`}</Text>
      {removed ? <StatusBadge label={removed} tone="bad" /> : children}
    </Card>
  );
}

function Posts({ data }: { data: { posts: (Authored & { removedBy: string | null })[] } }) {
  if (!Array.isArray(data?.posts)) return null;
  return (
    <Section title={`Üye gönderileri (${data.posts.length})`}>
      <Body muted>En yeni gönderiler; kaldırılanlar işaretli kalır.</Body>
      {data.posts.length === 0 ? <Body muted>Henüz gönderi yok.</Body> : null}
      {data.posts.map((row) => (
        <AuthoredCard key={row.id} row={row} removed={row.deletedAt ? (row.removedBy ? "yönetici kaldırdı" : "yazarı sildi") : null}>
          <ActionButton action="community.removePost" fields={{ postId: row.id }} label="Kaldır" variant="danger" compact confirm="Gönderi kaldırılacak." />
        </AuthoredCard>
      ))}
    </Section>
  );
}

function Comments({ data }: { data: { comments: (Authored & { articleTitle: string | null })[]; messages: Authored[] } }) {
  if (!Array.isArray(data?.comments)) return null;
  return (
    <>
      <Section title={`Yazı yorumları (${data.comments.length})`}>
        {data.comments.length === 0 ? <Body muted>Henüz yorum yok.</Body> : null}
        {data.comments.map((row) => (
          <AuthoredCard key={row.id} row={row} extra={row.articleTitle} removed={row.deletedAt ? "kaldırıldı" : null}>
            <ActionButton action="admin.removeComment" fields={{ commentId: row.id }} label="Kaldır" variant="danger" compact confirm="Yorum kaldırılacak." />
          </AuthoredCard>
        ))}
      </Section>
      <Section title={`Sohbet mesajları (${data.messages.length})`}>
        {data.messages.length === 0 ? <Body muted>Henüz mesaj yok.</Body> : null}
        {data.messages.map((row) => (
          <AuthoredCard key={row.id} row={row} removed={row.deletedAt ? "kaldırıldı" : null}>
            <ActionButton action="admin.removeChatMessage" fields={{ messageId: row.id }} label="Kaldır" variant="danger" compact confirm="Mesaj kaldırılacak." />
          </AuthoredCard>
        ))}
      </Section>
    </>
  );
}

function Communities({ data }: { data: { communities: { id: string; name: string; slug: string; memberCount: number; archived: boolean }[] } }) {
  if (!Array.isArray(data?.communities)) return null;
  return (
    <>
      <Card style={{ gap: space.sm }}>
        <Text style={type.heading}>Topluluk aç</Text>
        <Body muted>Konu gruplarını yalnızca yöneticiler açar ve arşivler. Arşivlenen topluluk okunur ama yeni üye ve gönderi almaz.</Body>
        <ActionForm
          action="community.createCommunity"
          fields={[
            { name: "name", label: "Ad", required: true, max: 60 },
            { name: "description", label: "Açıklama (isteğe bağlı)", max: 500 },
          ]}
          submitLabel="Topluluk aç"
          resetOnDone
        />
      </Card>
      {data.communities.length === 0 ? <Body muted>Henüz topluluk yok.</Body> : null}
      {data.communities.map((community) => (
        <Card key={community.id} style={{ gap: space.xs }}>
          <Text style={type.heading}>{community.name}</Text>
          <Text style={type.meta}>{community.slug}</Text>
          <KeyValue label="Üye" value={String(community.memberCount)} />
          <StatusBadge label={community.archived ? "arşivlendi" : "açık"} tone={community.archived ? "neutral" : "good"} />
          {!community.archived ? (
            <ActionButton
              action="community.archiveCommunity"
              fields={{ communityId: community.id }}
              label="Arşivle"
              compact
              confirm={`“${community.name}” arşivlenecek; okunur ama yeni üye ve gönderi almaz.`}
            />
          ) : null}
        </Card>
      ))}
    </>
  );
}

function BannedWords({ data }: { data: { words: { id: string; word: string; createdAt: string; deletedAt: string | null }[] } }) {
  if (!Array.isArray(data?.words)) return null;
  const live = data.words.filter((row) => row.deletedAt === null).length;
  return (
    <>
      <Card style={{ gap: space.sm }}>
        <Text style={type.heading}>{`Yasaklı kelimeler (${live})`}</Text>
        <ActionForm action="admin.addBannedWord" fields={[{ name: "word", label: "Kelime", required: true, max: 100 }]} submitLabel="Ekle" resetOnDone />
      </Card>
      <Notice>Bu listedeki kelimeler yorumlarda ve sohbette otomatik yıldızlanır. Eşleştirme büyük/küçük harfe duyarsız ve ek almış biçimleri de yakalar; liste bu yüzden yönetici tarafından denetlenir.</Notice>
      {data.words.length === 0 ? <Body muted>Listede kelime yok.</Body> : null}
      {data.words.map((row) => (
        <Card key={row.id} style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={type.heading}>{row.word}</Text>
            <Text style={type.meta}>{formatDate(row.createdAt, true)}</Text>
          </View>
          {row.deletedAt ? (
            <StatusBadge label="kaldırıldı" tone="bad" />
          ) : (
            <ActionButton action="admin.removeBannedWord" fields={{ wordId: row.id }} label="Kaldır" compact confirm={`“${row.word}” yasaklı listeden çıkarılacak.`} />
          )}
        </Card>
      ))}
    </>
  );
}

function Anon({ data, view, onView }: { data: { items: { id: string; body: string; createdAt: string; unread: boolean }[] }; view: "inbox" | "archive"; onView: (view: "inbox" | "archive") => void }) {
  if (!Array.isArray(data?.items)) return null;
  return (
    <>
      <Notice title="Yayımlamadan önce">
        Gönderenler mesajın adları olmadan, kısaltılarak veya düzenlenerek yayımlanmasını kabul etti. Gerçek bir kişiyi teşhir eden, özel hayatına giren, +18 ya da siyasi içerikleri yayımlamayın; kişiyi tanınır kılan ayrıntıları çıkarın. Gönderenin kimliği bu panelde gösterilmez.
      </Notice>
      <Chips
        options={[
          { value: "inbox", label: "Gelen kutusu" },
          { value: "archive", label: "Arşiv" },
        ]}
        value={view}
        onChange={(next) => onView(next ?? "inbox")}
      />
      {data.items.length === 0 ? <Body muted>{view === "inbox" ? "Kutuda yeni mesaj yok." : "Arşivde mesaj yok."}</Body> : null}
      {data.items.map((message) => (
        <Card key={message.id} style={{ gap: space.sm }}>
          <Text selectable style={type.body}>
            {message.body}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <Text style={type.meta}>{formatDate(message.createdAt, true)}</Text>
            {message.unread ? <StatusBadge label="yeni" tone="good" /> : null}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            {view === "inbox" ? <ActionButton action="community.archiveAnonMessage" fields={{ messageId: message.id }} label="Arşivle" compact /> : null}
            <ActionButton action="community.removeAnonMessage" fields={{ messageId: message.id }} label="Kaldır" variant="danger" compact confirm="Kurallara aykırı bu mesaj kaldırılsın mı?" />
          </View>
        </Card>
      ))}
      <Text style={type.meta}>Anonim mesajlar yazıldıktan bir yıl sonra kalıcı olarak silinir. Yayımlanan metin yazıda kalır.</Text>
    </>
  );
}
