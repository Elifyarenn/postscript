/**
 * Sistem: the publisher details the contract template needs (one empty value
 * stops every promotion, since the contract cannot render) and a new KVKK
 * notice version.
 */
import { Stack } from "expo-router";
import { Text } from "react-native";
import { Body, Card, Notice } from "@/components/ui";
import { ActionForm, Section, ViewScreen, formatDate } from "@/components/kit";
import { useView } from "@/lib/team";
import { space, type } from "@/theme";

type Settings = {
  settings: Record<string, string | null>;
  fields: { key: string; label: string; hint: string | null }[];
  kvkkVersions: { version: number; title: string; publishedAt: string; isCurrent: boolean }[];
  renderCheck: { ok: true } | { ok: false; reason: string };
};

export default function AdminSettings() {
  const query = useView<Settings>("admin.settings");
  return (
    <>
      <Stack.Screen options={{ title: "Sistem" }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            <Section title="Yayıncı bilgileri">
              {data.renderCheck.ok ? (
                <Notice tone="success">Örnek sözleşme bu bilgilerle hazırlanabiliyor.</Notice>
              ) : (
                <Notice tone="danger" title="Örnek sözleşme hazırlanamadı">
                  {data.renderCheck.reason}
                </Notice>
              )}
              <Card style={{ gap: space.sm }}>
                <Body muted>Bu alanlar sözleşme şablonundaki yer tutucuları doldurur. Biri boşken hiçbir yazar terfi ettirilemez, çünkü sözleşme render edilemez.</Body>
                {/* The action reads every key, so every key is a field here */}
                <ActionForm
                  action="admin.saveSiteSettings"
                  initial={Object.fromEntries(data.fields.map((field) => [field.key, data.settings[field.key] ?? ""]))}
                  fields={data.fields.map((field) => ({ name: field.key, label: field.label, kind: "text" as const, required: true, hint: field.hint ?? undefined }))}
                  submitLabel="Yayıncı bilgilerini kaydet"
                />
              </Card>
            </Section>

            <Section title="KVKK sürümleri">
              {data.kvkkVersions.length === 0 ? <Body muted>Yayımlanmış sürüm yok.</Body> : null}
              {data.kvkkVersions.map((row) => (
                <Card key={row.version} style={{ gap: 2 }}>
                  <Text style={type.name}>{`Sürüm ${row.version}${row.isCurrent ? " · geçerli" : ""}`}</Text>
                  <Text style={type.meta}>{`${row.title} · ${formatDate(row.publishedAt, true)}`}</Text>
                </Card>
              ))}
            </Section>

            <Section title="KVKK aydınlatma metni">
              <Card style={{ gap: space.sm }}>
                <ActionForm
                  action="admin.publishKvkkVersion"
                  initial={{ title: "KVKK Aydınlatma Metni", notifyMembers: true }}
                  fields={[
                    { name: "title", label: "Başlık", kind: "text", required: true },
                    { name: "bodyMarkdown", label: "Metin (markdown)", kind: "multiline", required: true },
                    {
                      name: "notifyMembers",
                      kind: "checkbox",
                      label:
                        "Esaslı değişiklik: üyelere panel bildirimi ve e-posta gönder. Yazım düzeltmesi gibi küçük değişikliklerde işareti kaldırın; yeni sürüm yine de panelde her üyeye bir kez gösterilir.",
                    },
                  ]}
                  submitLabel="Yeni sürüm yayınla"
                  confirm="Yeni KVKK sürümü yayınlanır; önceki sürüm güncel olmaktan çıkar. İşaretliyse tüm üyelere bildirim ve e-posta gider."
                />
              </Card>
            </Section>
          </>
        )}
      </ViewScreen>
    </>
  );
}
