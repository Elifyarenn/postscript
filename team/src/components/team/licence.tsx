/**
 * The electronic licence box (D-387): the form for exactly the text or file
 * about to be sent, read and accepted before the submit. The accepted form's id
 * and hash travel with the submit; the server refuses a mismatch.
 */
import { useState } from "react";
import { Text, View } from "react-native";
import { Button, Card, Checkbox, Notice } from "@/components/ui";
import { messageOf } from "@/components/kit";
import { htmlToPlainText } from "@/lib/html-text";
import { runTeamAction } from "@/lib/team";
import { space, type } from "@/theme";

export type Licence = { formId: string; textHash: string; illustrationId?: string };
type Preview = { ok: true; formId: string; textHash: string; html: string; illustrationId?: string };

export function LicenceBox({
  preview,
  input,
  onAccepted,
  disabled,
}: {
  preview: "writer.previewArticleLicence" | "cizer.previewDrawingLicence";
  input: () => Promise<Record<string, unknown>> | Record<string, unknown>;
  onAccepted: (licence: Licence | null) => void;
  disabled?: boolean;
}) {
  const [form, setForm] = useState<Preview | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);

  const open = async () => {
    setLoading(true);
    setError(null);
    setAccepted(false);
    onAccepted(null);
    try {
      const answer = await runTeamAction(preview, (await input()) as never);
      setForm(answer.result as unknown as Preview);
    } catch (caught) {
      setError(caught);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card style={{ gap: space.md }}>
      <Text style={type.heading}>Elektronik yayın ruhsatı</Text>
      <Text style={type.small}>Göndermeden önce bu metin için ruhsat formunu okuyup onaylarsınız. Metni değiştirirseniz formu yeniden açın.</Text>
      {error ? <Notice tone="danger">{messageOf(error)}</Notice> : null}
      {form ? (
        <View style={{ gap: space.sm }}>
          <Text selectable style={type.body}>
            {htmlToPlainText(form.html)}
          </Text>
          <Checkbox
            label="Ruhsat formunu okudum, bu metin için onaylıyorum."
            checked={accepted}
            onChange={(next) => {
              setAccepted(next);
              onAccepted(next ? { formId: form.formId, textHash: form.textHash, illustrationId: form.illustrationId } : null);
            }}
          />
        </View>
      ) : null}
      <Button label={form ? "Formu yeniden aç" : "Ruhsat formunu aç"} variant="secondary" loading={loading} disabled={disabled} onPress={() => void open()} />
    </Card>
  );
}
