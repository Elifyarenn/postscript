/**
 * Duyurular (admin): targeted announcements with a severity, published from a
 * draft, and each published one's read and acknowledgement report. Critical
 * ones always require an acknowledgement.
 */
import { Text, View } from "react-native";
import { Stack } from "expo-router";
import { Body, Card } from "@/components/ui";
import { ActionButton, ActionForm, Expander, KeyValue, Section, StatusBadge, TextBlock, ViewScreen, formatDate } from "@/components/kit";
import { useView } from "@/lib/team";
import { statusLabel } from "@/lib/labels";
import { space, type } from "@/theme";

type ReportRow = { userId: string; displayName: string; email: string; role: string; readAt: string | null; acknowledgedAt: string | null };
type Announcement = {
  id: string;
  title: string;
  bodyMarkdown: string;
  audience: "writers" | "editors" | "all_staff";
  severity: "info" | "important" | "critical";
  requiresAcknowledgement: boolean;
  pinned: boolean;
  publishedAt: string | null;
  createdAt: string;
  report: ReportRow[];
};

const AUDIENCE_LABELS: Record<string, string> = { writers: "Yazarlar", editors: "Editörler", all_staff: "Tüm ekip" };
const AUDIENCE_OPTIONS = Object.entries(AUDIENCE_LABELS).map(([value, label]) => ({ value, label }));
const SEVERITY_OPTIONS = [
  { value: "info", label: "Bilgilendirme" },
  { value: "important", label: "Önemli" },
  { value: "critical", label: "Kritik" },
];
const SEVERITY_TONE = { info: "neutral", important: "warn", critical: "bad" } as const;

export default function AdminAnnouncements() {
  const query = useView<{ announcements: Announcement[] }>("admin.announcements");
  return (
    <>
      <Stack.Screen options={{ title: "Duyurular" }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            <Body muted>Ekibe hedefli duyuru yayınlayın ve okundu onaylarını denetleyin.</Body>
            <Section title="Yeni duyuru">
              <Card style={{ gap: space.sm }}>
                <ActionForm
                  action="admin.createAnnouncement"
                  initial={{ audience: "writers", severity: "info" }}
                  fields={[
                    { name: "title", label: "Başlık", kind: "text", required: true, max: 200 },
                    { name: "bodyMarkdown", label: "Metin (markdown)", kind: "multiline", required: true },
                    { name: "audience", label: "Hedef kitle", kind: "choice", required: true, options: AUDIENCE_OPTIONS },
                    { name: "severity", label: "Önem seviyesi", kind: "choice", required: true, options: SEVERITY_OPTIONS },
                    { name: "requiresAcknowledgement", label: "Onay gerektirir (onaylanmadan yazar paneli açılmaz)", kind: "checkbox" },
                    { name: "pinned", label: "Listenin en üstüne sabitle", kind: "checkbox" },
                  ]}
                  submitLabel="Taslak oluştur"
                  resetOnDone
                />
                <Text style={type.meta}>Kritik seviyedeki duyurular her zaman onay gerektirir; kutu işaretli olmasa da zorunludur.</Text>
              </Card>
            </Section>

            <Section title="Duyurular">
              {data.announcements.length === 0 ? <Body muted>Henüz duyuru yok.</Body> : null}
              {data.announcements.map((row) => (
                <AnnouncementCard key={row.id} row={row} />
              ))}
            </Section>
          </>
        )}
      </ViewScreen>
    </>
  );
}

function AnnouncementCard({ row }: { row: Announcement }) {
  const read = row.report.filter((person) => person.readAt).length;
  const acknowledged = row.report.filter((person) => person.acknowledgedAt).length;
  return (
    <Card style={{ gap: space.sm }}>
      <Text style={type.heading}>{row.title}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
        <StatusBadge status={row.severity} tone={SEVERITY_TONE[row.severity]} />
        <StatusBadge label={AUDIENCE_LABELS[row.audience] ?? row.audience} tone="neutral" />
        {row.requiresAcknowledgement ? <StatusBadge label="Onay gerekli" tone="warn" /> : null}
        {row.pinned ? <StatusBadge label="Sabit" tone="neutral" /> : null}
        <StatusBadge label={row.publishedAt ? `Yayın ${formatDate(row.publishedAt)}` : "Taslak"} tone={row.publishedAt ? "good" : "neutral"} />
      </View>
      <Expander title="Metin">
        <TextBlock text={row.bodyMarkdown} />
      </Expander>
      {!row.publishedAt ? (
        <ActionButton action="admin.publishAnnouncement" fields={{ announcementId: row.id }} label="Yayınla" variant="primary" confirm="Duyuru yayınlanacak. Devam edilsin mi?" />
      ) : (
        <Expander title={`Okunma raporu · ${read}/${row.report.length} okudu${row.requiresAcknowledgement || row.severity === "critical" ? ` · ${acknowledged} onayladı` : ""}`}>
          {row.report.length === 0 ? <Body muted>Bu kitlede kimse yok.</Body> : null}
          {row.report.map((person) => (
            <View key={person.userId} style={{ gap: 2, paddingVertical: space.xs }}>
              <Text style={type.heading}>{person.displayName}</Text>
              <KeyValue label="Rol" value={statusLabel(person.role)} />
              <KeyValue label="Okundu" value={person.readAt ? formatDate(person.readAt, true) : "—"} />
              <KeyValue label="Onaylandı" value={person.acknowledgedAt ? formatDate(person.acknowledgedAt, true) : "—"} />
            </View>
          ))}
        </Expander>
      )}
    </Card>
  );
}
