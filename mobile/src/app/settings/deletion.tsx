/**
 * F4. Account deletion is a request, not an instant purge (§5.4): the daily
 * job anonymises the account 30 days later, and the member can cancel until
 * then. What is kept, and why, is explained before the request is sent.
 */
import { useCallback, useState } from "react";
import { Alert, View } from "react-native";
import { Stack } from "expo-router";
import { api } from "@/api/client";
import type { Me } from "@/api/types";
import { Body, Button, Card, Checkbox, Notice, Page, Title } from "@/components/ui";
import { formError, useSubmit } from "@/components/account/form";
import { SignedInGate } from "@/components/account/signed-in-gate";
import { useSession } from "@/lib/session";
import { dayDate } from "@/lib/time";
import { space } from "@/theme";

const GRACE_DAYS = 30;

export default function DeletionScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Hesabı sil" }} />
      <SignedInGate>{(me) => <Deletion me={me} />}</SignedInGate>
    </>
  );
}

function Deletion({ me }: { me: Me }) {
  const { refreshMe } = useSession();
  const [understood, setUnderstood] = useState(false);

  const request = useSubmit(
    useCallback(async () => {
      await api("/me/deletion", { method: "POST" });
      await refreshMe();
    }, [refreshMe]),
  );
  const cancel = useSubmit(
    useCallback(async () => {
      await api("/me/deletion", { method: "DELETE" });
      await refreshMe();
    }, [refreshMe]),
  );

  if (me.deletionRequestedAt) {
    const due = new Date(new Date(me.deletionRequestedAt).getTime() + GRACE_DAYS * 86_400_000).toISOString();
    return (
      <Page>
        <Notice tone="danger" title="Silme talebiniz alındı">
          {`Hesabınız ${dayDate(due)} tarihinden sonra silinecek. O güne kadar talebinizi geri alabilirsiniz.`}
        </Notice>
        {cancel.error ? <Notice tone="danger">{formError(cancel.error) ?? ""}</Notice> : null}
        <Button label="Silme talebini geri al" loading={cancel.pending} onPress={() => void cancel.submit()} />
      </Page>
    );
  }

  return (
    <Page>
      <Card>
        <Title level={2}>Silmeden önce</Title>
        <View style={{ gap: space.sm }}>
          <Body>{`• Talebinizden ${GRACE_DAYS} gün sonra hesabınız kapatılır ve kişisel verileriniz anonimleştirilir. Bu süre içinde talebi geri alabilirsiniz.`}</Body>
          <Body>• Gönderileriniz, mesajlarınız, takip ve kayıt listeleriniz, bildirim tercihleriniz ve telefon kayıtlarınız silinir.</Body>
          <Body>• Yayımlanmış yazılar ile yazar sözleşmesi ve yayın izni kayıtları, yasal saklama yükümlülükleri nedeniyle adınızdan ayrılarak saklanır.</Body>
          <Body>• Bu işlem tamamlandıktan sonra geri alınamaz.</Body>
        </View>
      </Card>
      <Checkbox label="Yukarıdakileri okudum, hesabımın silinmesini istiyorum" checked={understood} onChange={setUnderstood} />
      {request.error ? <Notice tone="danger">{formError(request.error) ?? ""}</Notice> : null}
      <Button
        label="Hesabımı silme talebi gönder"
        variant="danger"
        disabled={!understood}
        loading={request.pending}
        onPress={() =>
          Alert.alert("Emin misiniz?", `Hesabınız ${GRACE_DAYS} gün sonra silinecek.`, [
            { text: "Vazgeç", style: "cancel" },
            { text: "Talep gönder", style: "destructive", onPress: () => void request.submit() },
          ])
        }
      />
    </Page>
  );
}
