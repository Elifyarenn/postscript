/**
 * Medya: the shared library. Each item needs a licence before any article
 * using it can be published (D-268). Images up to the panel's limit, PDFs for
 * permission letters and contracts.
 */
import { useState } from "react";
import { Text } from "react-native";
import { Image } from "expo-image";
import { Stack } from "expo-router";
import { Body, Button, Card, Notice, TextField } from "@/components/ui";
import { ActionFeedback, ActionForm, Choice, Expander, StatusBadge, ViewScreen, formatDate } from "@/components/kit";
import { appendFile, formatSize, pickFile, type PickedFile } from "@/lib/files";
import { useTeamAction, useView } from "@/lib/team";
import { LICENSE_OPTIONS } from "@/lib/licences";
import { bearerHeaders } from "@/api/client";
import { API_BASE } from "@/lib/config";
import { space, type } from "@/theme";

type Media = { id: string; mime: string; size: number; altText: string | null; licenseType: string | null; licenseSource: string | null; createdAt: string; usedBy: number; originalName?: string | null };
type Library = { items: Media[]; maxImageBytes: number; maxPdfBytes: number };

export default function EditorMedia() {
  const query = useView<Library>("editor.media");
  return (
    <>
      <Stack.Screen options={{ title: "Medya" }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            <UploadMedia data={data} />
            {data.items.map((item) => (
              <Card key={item.id} style={{ gap: space.sm }}>
                {item.mime.startsWith("image/") ? (
                  <Image source={{ uri: `${API_BASE}/team/files/media/${item.id}`, headers: bearerHeaders() }} style={{ width: "100%", height: 160, borderRadius: 8 }} contentFit="contain" accessibilityLabel={item.altText ?? "Görsel"} />
                ) : (
                  <Text style={type.heading}>PDF belge</Text>
                )}
                <Text style={type.meta}>{`${formatSize(item.size)} · ${formatDate(item.createdAt)} · ${item.usedBy} yazıda`}</Text>
                {item.licenseType ? <StatusBadge label={LICENSE_OPTIONS.find((o) => o.value === item.licenseType)?.label ?? item.licenseType} tone="good" /> : <StatusBadge label="Lisans eksik" tone="bad" />}
                <Expander title="Lisans ve açıklama">
                  <ActionForm
                    action="editor.updateMediaLicense"
                    hidden={{ mediaId: item.id }}
                    initial={{ licenseType: item.licenseType, licenseSource: item.licenseSource, altText: item.altText }}
                    fields={[
                      { name: "licenseType", label: "Lisans", kind: "choice", options: LICENSE_OPTIONS, required: true },
                      { name: "licenseSource", label: "Kaynak / sahibi" },
                      { name: "altText", label: "Alternatif metin" },
                    ]}
                  />
                </Expander>
              </Card>
            ))}
          </>
        )}
      </ViewScreen>
    </>
  );
}

function UploadMedia({ data }: { data: Library }) {
  const upload = useTeamAction("editor.uploadMedia");
  const [file, setFile] = useState<PickedFile | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const [licenseType, setLicenseType] = useState<string | null>(null);
  const [licenseSource, setLicenseSource] = useState("");
  const [altText, setAltText] = useState("");
  return (
    <Expander title="Medya yükle">
      <Button
        label={file ? "Başka dosya seç" : "Dosya seç (görsel ya da PDF)"}
        variant="secondary"
        onPress={async () => {
          setPickError(null);
          const picked = await pickFile({ types: ["image/jpeg", "image/png", "image/webp", "application/pdf"], maxMb: Math.max(data.maxImageBytes, data.maxPdfBytes) / 1024 / 1024 });
          if (picked && "error" in picked) return setPickError(picked.error);
          if (picked) setFile(picked);
        }}
      />
      {file ? <Body muted>{`${file.name} · ${formatSize(file.size)}`}</Body> : null}
      {pickError ? <Notice tone="danger">{pickError}</Notice> : null}
      <Choice label="Lisans" options={LICENSE_OPTIONS} value={licenseType} onChange={setLicenseType} />
      <TextField label="Kaynak / sahibi" value={licenseSource} onChangeText={setLicenseSource} />
      <TextField label="Alternatif metin" value={altText} onChangeText={setAltText} />
      <ActionFeedback error={upload.error} message={upload.message} />
      <Button
        label="Yükle"
        loading={upload.pending}
        disabled={!file}
        onPress={async () => {
          if (!file) return;
          const form = new FormData();
          form.append("licenseType", licenseType ?? "");
          form.append("licenseSource", licenseSource);
          form.append("altText", altText);
          appendFile(form, "file", file);
          if (await upload.run(form)) {
            setFile(null);
            setLicenseSource("");
            setAltText("");
          }
        }}
      />
    </Expander>
  );
}
