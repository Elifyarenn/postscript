/** Kullanıcılar (D-087): every account by kind, searchable; a row opens the account card. */
import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { Body, Button, Card, TextField } from "@/components/ui";
import { Chips, Row, Section, StatusBadge, ViewScreen, formatDate, messageOf } from "@/components/kit";
import { openPanelFile } from "@/lib/files";
import { useView } from "@/lib/team";
import { statusLabel } from "@/lib/labels";
import { space, type } from "@/theme";

type Segment = "all" | "writers" | "editors" | "illustrators" | "authorized" | "readers";

export type UserListRow = {
  id: string;
  email: string;
  displayName: string;
  penName: string | null;
  role: string;
  writerStatus: string | null;
  editorStatus: string | null;
  emailVerifiedAt: string | null;
  birthDate: string | null;
  isBanned: boolean;
  writerArea: string | null;
  writerArea2: string | null;
  createdAt: string;
  isMainEditor: boolean;
  isIllustrator: boolean;
  isAuthorized: boolean;
  totpEnabled: boolean;
  kvkkConsentAt: string | null;
  kvkkConsentVersion: number | null;
  age: number | null;
  underAge: boolean;
  articleCount: number;
  publishedCount: number;
  editorAreas: string[];
  applicationStatus: string | null;
};

// Same names and wording as panel/src/lib/user-segments.ts
const SEGMENTS: { value: Segment; label: string; description: string }[] = [
  { value: "all", label: "Hepsi", description: "Rol değiştirme, kimlik doğrulama ve hesap işlemleri." },
  { value: "writers", label: "Yazarlar", description: "Yazar durumu, alanlar ve yazı sayıları. Editor & Yazar hesapları da burada." },
  { value: "editors", label: "Editörler", description: "Editör durumu, sorumlu olunan alanlar ve iki adımlı doğrulama." },
  { value: "illustrators", label: "Tasarımcılar", description: "Dergiye görsel üreten hesaplar. Hem yazan hem çizen hesaplar da burada." },
  { value: "authorized", label: "Yetkililer", description: "Dergi adına yetkili hesaplar. İşaret bir rol değildir; panele giriş vermez." },
  {
    value: "readers",
    label: "Kullanıcılar",
    description: "Rolü olmayan okuyucu hesapları: doğrulama, yaş, KVKK onayı ve yazar başvurusu. Tasarımcılar burada değil, kendi listelerinde.",
  },
];

// A çizer is a mark, not a role, but the web filter offers it among the roles (D-246)
const ROLE_FILTERS = ["user", "writer", "editor", "admin", "illustrator"];

/** The panel's role tags (rbac.ts panelRoleBadges): hybrids and main editors tagged apart (D-060, D-312). */
export function roleBadges(person: { role: string; writerStatus: string | null; isMainEditor: boolean; isIllustrator: boolean }): string[] {
  const hybrid = person.role === "editor" && person.writerStatus !== null;
  if (hybrid) return person.isMainEditor ? ["main_editor", "writer"] : ["editor_writer"];
  if (person.role === "editor" && person.isMainEditor) return ["main_editor"];
  if (person.role === "user" && person.isIllustrator) return ["illustrator"];
  return [person.role];
}

/** The figures each list's web columns show, folded into one line. */
function metaOf(row: UserListRow, segment: Segment): string {
  const parts: string[] = [];
  if (segment === "writers") {
    parts.push(`${row.articleCount} yazı · ${row.publishedCount} yayında`);
    if (row.writerArea) parts.push(row.writerArea2 ? `${row.writerArea} · ${row.writerArea2}` : row.writerArea);
  } else if (segment === "editors") {
    parts.push(row.editorAreas.length > 0 ? row.editorAreas.join(" · ") : "Sorumlu alan yok");
    parts.push(row.totpEnabled ? "2FA açık" : "2FA kapalı");
  } else if (segment === "readers") {
    parts.push(row.emailVerifiedAt ? `Doğrulandı ${formatDate(row.emailVerifiedAt)}` : "doğrulanmadı");
    parts.push(row.age === null ? "yaş —" : `${row.age} yaş${row.underAge ? " · reşit değil" : ""}`);
    parts.push(row.kvkkConsentAt ? `KVKK v${row.kvkkConsentVersion ?? "?"}` : "KVKK yok");
  } else if (row.writerArea) {
    parts.push(row.writerArea2 ? `${row.writerArea} · ${row.writerArea2}` : row.writerArea);
  }
  parts.push(`Kayıt ${formatDate(row.createdAt)}`);
  return parts.join(" · ");
}

export default function AdminUsers() {
  const router = useRouter();
  const [segment, setSegment] = useState<Segment>("all");
  const [role, setRole] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [q, setQ] = useState("");
  const query = useView<{ segment: Segment; users: UserListRow[] }>("admin.users", { segment, role: segment === "all" ? role : null, q });
  const meta = SEGMENTS.find((item) => item.value === segment)!;
  return (
    <>
      <Stack.Screen options={{ title: "Kullanıcılar" }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            <Chips options={SEGMENTS.map(({ value, label }) => ({ value, label }))} value={segment} onChange={(next) => setSegment(next ?? "all")} />
            <Body muted>{meta.description}</Body>
            <Button
              label="Ekip üyeliklerini indir (JSON)"
              variant="ghost"
              compact
              onPress={() => openPanelFile("export", "team-memberships.json", "ekip-uyelikleri.json").catch((error: unknown) => Alert.alert("İndirilemedi", messageOf(error)))}
            />
            <Card style={{ gap: space.sm }}>
              <TextField label="Ara" value={draft} onChangeText={setDraft} placeholder="Ad veya e-posta" returnKeyType="search" onSubmitEditing={() => setQ(draft.trim())} autoCapitalize="none" />
              {segment === "all" ? (
                <View style={{ gap: space.xs }}>
                  <Text style={type.meta}>Rol</Text>
                  <Chips options={ROLE_FILTERS.map((value) => ({ value, label: statusLabel(value) }))} value={role} onChange={setRole} />
                </View>
              ) : null}
              <Button label="Uygula" variant="secondary" compact onPress={() => setQ(draft.trim())} />
            </Card>
            <Section title={`${data.users.length} hesap`}>
              {data.users.length === 0 ? <Body muted>Bu filtreye uyan kullanıcı yok.</Body> : null}
              {data.users.map((row) => (
                <Row
                  key={row.id}
                  title={row.penName ? `${row.displayName} (${row.penName})` : row.displayName}
                  subtitle={row.email}
                  meta={metaOf(row, data.segment)}
                  onPress={() => router.push(`/admin/user/${row.id}`)}
                  badge={
                    <>
                      {roleBadges(row).map((badge) => (
                        <StatusBadge key={badge} status={badge} tone="neutral" />
                      ))}
                      {row.isIllustrator && row.role !== "user" ? <StatusBadge status="illustrator" tone="neutral" /> : null}
                      {row.isAuthorized ? <StatusBadge status="authorized" tone="neutral" /> : null}
                      {row.isBanned ? <StatusBadge label="Yasaklı" tone="bad" /> : null}
                      {row.writerStatus ? <StatusBadge status={row.writerStatus} /> : null}
                      {row.editorStatus === "suspended" ? <StatusBadge label="Editör askıda" tone="bad" /> : null}
                      {!row.emailVerifiedAt ? <StatusBadge label="E-posta doğrulanmadı" tone="warn" /> : null}
                      {row.applicationStatus ? <StatusBadge status={row.applicationStatus} /> : null}
                    </>
                  }
                />
              ))}
            </Section>
          </>
        )}
      </ViewScreen>
    </>
  );
}
