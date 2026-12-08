/**
 * Yazı alanları (D-055): the areas a candidate picks at registration. Areas
 * with writers can be renamed, re-quotaed, reordered or disabled, but only an
 * empty area can be deleted, since writers keep the area name as history.
 */
import { Text, View } from "react-native";
import { Stack } from "expo-router";
import { Body, Card, Notice } from "@/components/ui";
import { ActionButton, ActionForm, Expander, Section, StatusBadge, ViewScreen } from "@/components/kit";
import { useView } from "@/lib/team";
import { space, type } from "@/theme";

type Area = { id: string; name: string; quota: number; isActive: boolean; sortOrder: number; currentCount: number; full: boolean };

export default function AdminCategories() {
  const query = useView<{ areas: Area[] }>("admin.categories");
  return (
    <>
      <Stack.Screen options={{ title: "Yazı alanları" }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            <Body muted>Kayıt formundaki alanları yönetin: ekleme, düzenleme, kontenjan ve sıralama.</Body>
            <Section title="Yeni alan">
              <Card style={{ gap: space.sm }}>
                <Body muted>Yeni alan, kayıt formunda en alta eklenir; sıralamayı aşağıdan düzenleyebilirsiniz.</Body>
                <ActionForm
                  action="admin.createWriterArea"
                  initial={{ quota: "3" }}
                  fields={[
                    { name: "name", label: "Alan adı", kind: "text", required: true, max: 80 },
                    { name: "quota", label: "Kontenjan", kind: "number", required: true, hint: "Bu alanda kaç yazar yer alabilir (1–99)." },
                  ]}
                  submitLabel="Alan ekle"
                  resetOnDone
                />
              </Card>
            </Section>

            <Section title={`Alanlar (${data.areas.length})`}>
              {data.areas.length === 0 ? <Body muted>Henüz alan yok.</Body> : null}
              {data.areas.map((area) => (
                <Card key={area.id} style={{ gap: space.sm }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" }}>
                    <Text style={[type.heading, { flexShrink: 1 }]}>{area.name}</Text>
                    <StatusBadge label={area.isActive ? "Aktif" : "Pasif"} tone={area.isActive ? "good" : "neutral"} />
                  </View>
                  <Text style={type.meta}>{`Yazarlar ${area.currentCount}/${area.quota} · Sıra ${area.sortOrder}`}</Text>
                  <Expander title="Düzenle">
                    <ActionForm
                      action="admin.updateWriterArea"
                      hidden={{ id: area.id }}
                      initial={{ name: area.name, quota: String(area.quota), sortOrder: String(area.sortOrder), isActive: area.isActive }}
                      fields={[
                        { name: "name", label: "Ad", kind: "text", max: 80 },
                        { name: "quota", label: "Kontenjan", kind: "number" },
                        { name: "sortOrder", label: "Sıra", kind: "number" },
                        { name: "isActive", label: "Kayıt formunda gösterilsin", kind: "checkbox" },
                      ]}
                      submitLabel="Kaydet"
                    />
                  </Expander>
                  <ActionButton
                    action="admin.deleteWriterArea"
                    fields={{ id: area.id }}
                    label="Alanı sil"
                    variant="danger"
                    compact
                    confirm={
                      area.currentCount > 0
                        ? `Bu alanda ${area.currentCount} yazar var — yalnızca boş alanlar silinebilir.`
                        : `"${area.name}" alanı silinecek. Devam edilsin mi?`
                    }
                  />
                </Card>
              ))}
            </Section>

            <Notice tone="info">Alanı silmek yalnızca içinde yazar yokken mümkündür; yazarları olan alanları pasife alabilirsiniz (mevcut yazarlar alan adını korur).</Notice>
          </>
        )}
      </ViewScreen>
    </>
  );
}
