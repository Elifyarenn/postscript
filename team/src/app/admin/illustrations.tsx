/**
 * Çizimler (D-362, D-372, D-381): the drawings çizers sent, for the admins
 * only, grouped by çizer. An admin files each under a category; changing it
 * does not touch a licence form already drawn from the file.
 */
import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { Image } from "expo-image";
import { Stack } from "expo-router";
import { Body, Button, Card, Notice } from "@/components/ui";
import { ActionButton, ActionFeedback, Chips, Choice, Section, ViewScreen, formatDate, messageOf } from "@/components/kit";
import { formatSize, openPanelFile } from "@/lib/files";
import { useTeamAction, useView } from "@/lib/team";
import { bearerHeaders } from "@/api/client";
import { API_BASE } from "@/lib/config";
import { space, type } from "@/theme";

type Drawing = {
  id: string;
  title: string;
  note: string | null;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  createdAt: string;
  issueNumber: number | null;
  areaId: string | null;
  areaName: string | null;
  illustratorId: string;
  illustratorName: string;
};
type Area = { id: string; name: string; isActive: boolean };

const ALL = "all";
const NO_AREA = "yok";

export default function AdminIllustrations() {
  const [filter, setFilter] = useState<string>(ALL);
  const query = useView<{ items: Drawing[]; areas: Area[] }>("admin.illustrations");
  return (
    <>
      <Stack.Screen options={{ title: "Çizimler" }} />
      <ViewScreen query={query}>
        {(data) => {
          const counts = new Map<string, number>();
          for (const item of data.items) counts.set(item.areaId ?? NO_AREA, (counts.get(item.areaId ?? NO_AREA) ?? 0) + 1);
          const items = filter === ALL ? data.items : data.items.filter((item) => (item.areaId ?? NO_AREA) === filter);
          const groups = new Map<string, { name: string; items: Drawing[] }>();
          for (const item of items) {
            const group = groups.get(item.illustratorId) ?? { name: item.illustratorName, items: [] };
            group.items.push(item);
            groups.set(item.illustratorId, group);
          }
          const tabs = [
            { value: ALL, label: "Tümü", count: data.items.length },
            ...data.areas.map((area) => ({ value: area.id, label: area.name, count: counts.get(area.id) ?? 0 })),
            { value: NO_AREA, label: "Kategorisiz", count: counts.get(NO_AREA) ?? 0 },
          ];
          return (
            <>
              <Body muted>Çizerlerin kendi panelinden adlandırıp gönderdiği çizimler. Yalnızca adminler görür; kategoriyi burada siz seçersiniz.</Body>
              <Notice tone="info" title="Ruhsat formu (çizim)">
                {'Gönderim yayın izni değildir. Bir çizerin bir sayıya gönderdiği çizimler için tek bir ruhsat formu hazırlanır: Sözleşmeler → "Bir sayının ruhsat formlarını hazırla". Form hazırlanınca çizere e-postayla gönderilir ve imzalı kopyası yazarlardaki gibi yüklenir. Kategori forma yazılmaz; değiştirmek hazırlanmış formu bozmaz.'}
              </Notice>
              <Chips options={tabs} value={filter} onChange={(next) => setFilter(next ?? ALL)} />
              {groups.size === 0 ? <Body muted>{filter !== ALL ? "Bu kategoride çizim yok." : "Henüz gönderilmiş çizim yok."}</Body> : null}
              {[...groups.entries()].map(([illustratorId, group]) => (
                <Section key={illustratorId} title={`${group.name} · ${group.items.length} çizim`}>
                  {group.items.map((item) => (
                    <DrawingCard key={item.id} item={item} areas={data.areas} />
                  ))}
                </Section>
              ))}
            </>
          );
        }}
      </ViewScreen>
    </>
  );
}

function DrawingCard({ item, areas }: { item: Drawing; areas: Area[] }) {
  const save = useTeamAction("admin.setIllustrationArea");
  const [areaId, setAreaId] = useState(item.areaId ?? "");
  return (
    <Card style={{ gap: space.sm }}>
      <Image
        source={{ uri: `${API_BASE}/team/files/illustration/${item.id}`, headers: bearerHeaders() }}
        style={{ width: "100%", height: 200, borderRadius: 8 }}
        contentFit="contain"
        accessibilityLabel={item.title}
      />
      <Text style={type.heading}>{item.title}</Text>
      <Text style={type.meta}>{`${item.areaName ?? "Kategorisiz"} · Kayıt ${item.id.slice(0, 8)}`}</Text>
      <Text style={type.meta}>
        {`${formatDate(item.createdAt, true)}${item.issueNumber !== null ? ` · Sayı ${item.issueNumber}` : ""} · ${formatSize(item.size)}${item.width && item.height ? ` · ${item.width}×${item.height}` : ""}`}
      </Text>
      {item.note ? <Body muted>{item.note}</Body> : null}
      <Choice
        label="Kategori"
        options={[{ value: "", label: "Kategorisiz" }, ...areas.map((area) => ({ value: area.id, label: `${area.name}${area.isActive ? "" : " (kapalı)"}` }))]}
        value={areaId}
        onChange={setAreaId}
      />
      <ActionFeedback error={save.error} message={save.message} />
      <Button label="Kategoriyi kaydet" variant="secondary" compact loading={save.pending} onPress={() => void save.run({ illustrationId: item.id, areaId })} />
      <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap" }}>
        <Button
          label="İndir / aç"
          variant="ghost"
          compact
          onPress={() => openPanelFile("illustration", item.id, item.title).catch((error: unknown) => Alert.alert("Açılamadı", messageOf(error)))}
        />
        <ActionButton
          action="cizer.removeIllustration"
          fields={{ illustrationId: item.id }}
          label="Kaldır"
          variant="danger"
          compact
          confirm={`"${item.title}" kaldırılsın mı? Dosya silinir, çizer de göremez; gönderilmemiş ruhsat formu da silinir. Geri alınamaz.`}
        />
      </View>
    </Card>
  );
}
