/**
 * Çizimlerim (D-362, D-372, D-387): upload a drawing for an issue with its
 * licence form accepted for exactly that file, see the ones handed in, remove
 * one. JPEG, PNG or WebP up to 4 MB; the server checks the bytes again.
 */
import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { Image } from "expo-image";
import { Stack } from "expo-router";
import { Body, Button, Card, Notice, TextField } from "@/components/ui";
import { ActionButton, ActionFeedback, Choice, Section, ViewScreen, formatDate, messageOf } from "@/components/kit";
import { LicenceBox, type Licence } from "@/components/team/licence";
import { appendFile, formatSize, openPanelFile, pickFile, sha256Of, type PickedFile } from "@/lib/files";
import { fieldErrorOf, useTeamAction, useView } from "@/lib/team";
import { bearerHeaders } from "@/api/client";
import { API_BASE } from "@/lib/config";
import { space, type } from "@/theme";

type Drawing = { id: string; title: string; note: string | null; mime: string; size: number; createdAt: string; issueNumber: number | null; areaName: string | null };
type Drawings = { items: Drawing[]; issues: { id: string; number: number; title: string | null }[]; maxMb: number; signsContract: boolean };
const TYPES = ["image/jpeg", "image/png", "image/webp"];

export default function IllustratorDrawings() {
  const query = useView<Drawings>("cizer.drawings");
  return (
    <>
      <Stack.Screen options={{ title: "Çizimlerim" }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            <UploadDrawing data={data} />
            <Section title="Yüklediklerim">
              {data.items.length === 0 ? <Body muted>Henüz çizim yüklemediniz.</Body> : null}
              {data.items.map((item) => (
                <Card key={item.id} style={{ gap: space.sm }}>
                  <Image
                    source={{ uri: `${API_BASE}/team/files/illustration/${item.id}`, headers: bearerHeaders() }}
                    style={{ width: "100%", height: 180, borderRadius: 8 }}
                    contentFit="contain"
                    accessibilityLabel={item.title}
                  />
                  <Text style={type.heading}>{item.title}</Text>
                  <Text style={type.meta}>{`${item.issueNumber ? `Sayı ${item.issueNumber} · ` : ""}${item.areaName ?? "Alan atanmadı"} · ${formatSize(item.size)} · ${formatDate(item.createdAt, true)}`}</Text>
                  {item.note ? <Body muted>{item.note}</Body> : null}
                  <View style={{ flexDirection: "row", gap: space.sm }}>
                    <Button
                      label="Aç"
                      variant="ghost"
                      compact
                      onPress={() => openPanelFile("illustration", item.id, item.title).catch((error: unknown) => Alert.alert("Açılamadı", messageOf(error)))}
                    />
                    <ActionButton action="cizer.removeIllustration" fields={{ illustrationId: item.id }} label="Kaldır" variant="danger" compact confirm="Çizim kaldırılır. Bu geri alınamaz." />
                  </View>
                </Card>
              ))}
            </Section>
          </>
        )}
      </ViewScreen>
    </>
  );
}

function UploadDrawing({ data }: { data: Drawings }) {
  const upload = useTeamAction("cizer.uploadIllustration");
  const [file, setFile] = useState<PickedFile | null>(null);
  const [hash, setHash] = useState<string | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [issueId, setIssueId] = useState<string | null>(null);
  const [licence, setLicence] = useState<Licence | null>(null);
  return (
    <Card style={{ gap: space.md }}>
      <Text style={type.title}>Çizim yükle</Text>
      <Choice label="Sayı" options={data.issues.map((issue) => ({ value: issue.id, label: `Sayı ${issue.number}${issue.title ? ` · ${issue.title}` : ""}` }))} value={issueId} onChange={setIssueId} />
      <TextField label="Başlık" value={title} onChangeText={setTitle} error={fieldErrorOf(upload.error, "title")} />
      <TextField label="Not (isteğe bağlı)" value={note} onChangeText={setNote} multiline />
      <Button
        label={file ? "Başka dosya seç" : "Görsel seç (JPEG, PNG, WebP)"}
        variant="secondary"
        onPress={async () => {
          setPickError(null);
          const picked = await pickFile({ types: TYPES, maxMb: data.maxMb });
          if (picked && "error" in picked) return setPickError(picked.error);
          if (!picked) return;
          setFile(picked);
          setLicence(null);
          setHash(await sha256Of(picked));
        }}
      />
      {file ? <Text style={type.small}>{`${file.name} · ${formatSize(file.size)}`}</Text> : null}
      {pickError ? <Notice tone="danger">{pickError}</Notice> : null}
      {data.signsContract && file && hash ? (
        <LicenceBox
          key={hash}
          preview="cizer.previewDrawingLicence"
          input={() => ({ sha256: hash, mime: file.mime, size: file.size })}
          onAccepted={setLicence}
        />
      ) : null}
      <ActionFeedback error={upload.error} message={upload.message} />
      <Button
        label="Yükle"
        loading={upload.pending}
        disabled={!file || !issueId || title.trim() === "" || (data.signsContract && !licence)}
        onPress={async () => {
          if (!file || !issueId) return;
          const form = new FormData();
          form.append("title", title);
          form.append("note", note);
          form.append("issueId", issueId);
          if (licence?.illustrationId) form.append("illustrationId", licence.illustrationId);
          if (licence) {
            form.append("licenceFormId", licence.formId);
            form.append("licenceTextHash", licence.textHash);
          }
          appendFile(form, "file", file);
          if (await upload.run(form)) {
            setFile(null);
            setHash(null);
            setTitle("");
            setNote("");
            setLicence(null);
          }
        }}
      />
    </Card>
  );
}
