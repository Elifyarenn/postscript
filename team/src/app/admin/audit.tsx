/** Denetim kaydı: append-only, read here; the newest 300 rows that match the filters. */
import { useState } from "react";
import { Alert, Text } from "react-native";
import { Stack } from "expo-router";
import { Body, Button, Card, TextField } from "@/components/ui";
import { Section, ViewScreen, formatDate, messageOf } from "@/components/kit";
import { openPanelFile } from "@/lib/files";
import { useView } from "@/lib/team";
import { space, type } from "@/theme";

type Filters = { action: string; entityType: string; from: string; to: string };
type AuditRow = { id: string; action: string; entityType: string; entityId: string | null; ip: string | null; createdAt: string; actorName: string | null };

const EMPTY: Filters = { action: "", entityType: "", from: "", to: "" };
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default function AdminAudit() {
  const [draft, setDraft] = useState<Filters>(EMPTY);
  const [applied, setApplied] = useState<Filters>(EMPTY);
  const query = useView<{ rows: AuditRow[] }>("admin.audit", applied);
  const set = (key: keyof Filters) => (value: string) => setDraft((current) => ({ ...current, [key]: value }));
  // A half-typed date would make the server's Date invalid, so only whole ones are sent
  const apply = () =>
    setApplied({
      action: draft.action.trim(),
      entityType: draft.entityType.trim(),
      from: DATE.test(draft.from.trim()) ? draft.from.trim() : "",
      to: DATE.test(draft.to.trim()) ? draft.to.trim() : "",
    });
  return (
    <>
      <Stack.Screen options={{ title: "Denetim kaydı" }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            <Body muted>Eklenebilir, değiştirilemez. Veritabanı seviyesinde de korunur.</Body>
            <Button
              label="CSV indir"
              variant="ghost"
              compact
              onPress={() =>
                openPanelFile("export", "audit.csv", "denetim-kaydi.csv", Object.fromEntries(Object.entries(applied).filter(([, value]) => Boolean(value)) as [string, string][])).catch((error: unknown) =>
                  Alert.alert("İndirilemedi", messageOf(error)),
                )
              }
            />
            <Card style={{ gap: space.sm }}>
              <TextField label="Eylem" value={draft.action} onChangeText={set("action")} placeholder="article.status" autoCapitalize="none" />
              <TextField label="Varlık" value={draft.entityType} onChangeText={set("entityType")} placeholder="articles" autoCapitalize="none" />
              <TextField label="Başlangıç" value={draft.from} onChangeText={set("from")} placeholder="YYYY-AA-GG" autoCapitalize="none" />
              <TextField label="Bitiş" value={draft.to} onChangeText={set("to")} placeholder="YYYY-AA-GG" autoCapitalize="none" />
              <Button label="Uygula" variant="secondary" compact onPress={apply} />
              <Button
                label="Temizle"
                variant="ghost"
                compact
                onPress={() => {
                  setDraft(EMPTY);
                  setApplied(EMPTY);
                }}
              />
            </Card>
            <Section title={`Son ${data.rows.length} kayıt`}>
              {data.rows.length === 0 ? <Body muted>Bu filtreye uyan kayıt yok.</Body> : null}
              {data.rows.map((row) => (
                <Card key={row.id} style={{ gap: 2 }}>
                  <Text selectable style={[type.heading, { fontVariant: ["tabular-nums"] }]}>
                    {row.action}
                  </Text>
                  <Text selectable style={type.small}>{`${row.entityType}${row.entityId ? ` · ${row.entityId.slice(0, 8)}…` : ""}`}</Text>
                  <Text style={type.meta}>{`${formatDate(row.createdAt, true)} · ${row.actorName ?? "sistem"} · IP ${row.ip ?? "—"}`}</Text>
                </Card>
              ))}
            </Section>
          </>
        )}
      </ViewScreen>
    </>
  );
}
