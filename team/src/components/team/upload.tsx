/** One file upload into a panel action: pick, show what was picked, send with the other fields. */
import { useState } from "react";
import { Text, View } from "react-native";
import { Button, Notice } from "@/components/ui";
import { ActionFeedback } from "@/components/kit";
import { appendFile, formatSize, pickFile, type PickedFile } from "@/lib/files";
import { useTeamAction, type ActionFields } from "@/lib/team";
import { space, type } from "@/theme";

export function UploadForm({
  action,
  fields = {},
  fileKey = "file",
  types,
  maxMb,
  label,
  submitLabel = "Yükle",
  onDone,
}: {
  action: string;
  fields?: ActionFields;
  fileKey?: string;
  types: string[];
  maxMb: number;
  label: string;
  submitLabel?: string;
  onDone?: () => void;
}) {
  const upload = useTeamAction(action);
  const [file, setFile] = useState<PickedFile | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  return (
    <View style={{ gap: space.sm }}>
      <Button
        label={file ? "Başka dosya seç" : label}
        variant="secondary"
        onPress={async () => {
          setPickError(null);
          const picked = await pickFile({ types, maxMb });
          if (picked && "error" in picked) setPickError(picked.error);
          else if (picked) setFile(picked);
        }}
      />
      {file ? <Text style={type.small}>{`${file.name} · ${formatSize(file.size)}`}</Text> : null}
      {pickError ? <Notice tone="danger">{pickError}</Notice> : null}
      <ActionFeedback error={upload.error} message={upload.message} />
      <Button
        label={submitLabel}
        loading={upload.pending}
        disabled={!file}
        onPress={async () => {
          if (!file) return;
          const form = new FormData();
          for (const [key, value] of Object.entries(fields)) if (value !== null && value !== undefined) form.append(key, String(value));
          appendFile(form, fileKey, file);
          if (await upload.run(form)) {
            setFile(null);
            onDone?.();
          }
        }}
      />
    </View>
  );
}
