/**
 * The KVKK notice. The text itself is the public /kvkk page (one copy, from
 * site_settings), opened in the in-app browser; when a newer version exists
 * the member confirms having read it, as on the web (D-104).
 */
import { useCallback, useState } from "react";
import { Stack } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { api } from "@/api/client";
import type { Me } from "@/api/types";
import { Body, Button, Card, Notice, Page, Title } from "@/components/ui";
import { formError, useSubmit } from "@/components/account/form";
import { SignedInGate } from "@/components/account/signed-in-gate";
import { SITE_ORIGIN } from "@/lib/config";
import { useSession } from "@/lib/session";

export default function KvkkScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Aydınlatma metni" }} />
      <SignedInGate>{(me) => <Kvkk me={me} />}</SignedInGate>
    </>
  );
}

function Kvkk({ me }: { me: Me }) {
  const { refreshMe } = useSession();
  const [opened, setOpened] = useState(false);
  const acknowledge = useSubmit(
    useCallback(async () => {
      if (!me.kvkk) return;
      await api("/me/kvkk", { method: "POST", body: { version: me.kvkk.version } });
      await refreshMe();
    }, [me.kvkk, refreshMe]),
  );

  async function open() {
    await WebBrowser.openBrowserAsync(`${SITE_ORIGIN}/kvkk`);
    setOpened(true);
  }

  return (
    <Page>
      <Card>
        <Title level={2}>{me.kvkk?.title ?? "KVKK Aydınlatma Metni"}</Title>
        <Body>
          Hangi kişisel verilerinizi, hangi amaçla ve ne kadar süre işlediğimizi; uygulamanın telefonunuzda neleri sakladığını ve anlık bildirimlerin nasıl
          gönderildiğini bu metinde anlatıyoruz.
        </Body>
        {me.kvkk ? <Body muted>{`Sürüm ${me.kvkk.version}`}</Body> : null}
        <Button label="Metni oku" variant="secondary" onPress={() => void open()} />
      </Card>
      {me.kvkk?.needsNotice ? (
        <>
          <Notice tone="info" title="Metin güncellendi">
            Son okuduğunuzdan bu yana aydınlatma metni değişti. Okuduktan sonra onaylayın.
          </Notice>
          {acknowledge.error ? <Notice tone="danger">{formError(acknowledge.error) ?? ""}</Notice> : null}
          <Button label="Okudum" disabled={!opened} loading={acknowledge.pending} onPress={() => void acknowledge.submit()} />
        </>
      ) : me.kvkk ? (
        <Notice tone="success">Güncel metni okudunuz.</Notice>
      ) : null}
    </Page>
  );
}
