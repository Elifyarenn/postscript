/**
 * The magazine's anonymous box (E3, D-185). It is not an anonymous DM to a
 * member: the words go to the admins without the sender's name. Before the
 * form the screen says plainly that the account and traffic record are kept;
 * the publish consent is a separate box the member ticks themselves (never
 * pre-ticked) and the server checks it again.
 */
import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { Stack } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import * as WebBrowser from "expo-web-browser";
import { api, errorMessage } from "@/api/client";
import { MAX_ANON_MESSAGE_LENGTH, type AnonState } from "@/api/community-types";
import { Body, Button, Checkbox, ErrorState, Loading, Notice, Page } from "@/components/ui";
import { charactersLeft } from "@/components/community/cache";
import { go, useDraft } from "@/components/community/hooks";
import { SignInGate } from "@/components/community/widgets";
import { SITE_ORIGIN } from "@/lib/config";
import { useSession } from "@/lib/session";
import { colors, fonts, radius, space } from "@/theme";

export default function AnonBoxScreen() {
  const { signedIn, me } = useSession();
  const draft = useDraft("anon");
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const state = useQuery({
    queryKey: ["anon-state"],
    queryFn: () => api<AnonState>("/anon"),
    enabled: signedIn && !!me?.settings.username,
  });

  if (!signedIn) {
    return (
      <>
        <Stack.Screen options={{ title: "Anonim kutu" }} />
        <SignInGate title="Anonim kutu üyelere açık" body="Dergiye anonim yazmak için giriş yapın." returnTo="/anon" />
      </>
    );
  }

  const left = charactersLeft(draft.text, MAX_ANON_MESSAGE_LENGTH);

  async function submit() {
    if (sending || !consent || !draft.text.trim() || left < 0) return;
    setSending(true);
    setError(null);
    try {
      const result = await api<{ ok: true; message: string }>("/anon", { method: "POST", body: { body: draft.text, publishConsent: true } });
      draft.clear();
      setConsent(false);
      setSent(result.message);
      void state.refetch();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSending(false);
    }
  }

  return (
    <Page>
      <Stack.Screen options={{ title: "Anonim kutu" }} />
      <View style={styles.banner}>
        <Text style={styles.bannerTitle}>Anonim kutu</Text>
        <Text style={styles.bannerText}>Adını söylemeden söylemek istediklerin.</Text>
      </View>

      <Notice tone="warning" title="Adınızı görmeyiz, ama anonim değilsiniz">
        Mesajınız yöneticilere adınız olmadan ulaşır. 5651 sayılı Kanun gereği hesabınızla ve trafik kaydıyla birlikte saklanır;
        yalnızca yetkili mercilerin hukuka uygun talebi üzerine paylaşılabilir. Başkalarının adını, özel hayatını veya kişisel
        bilgilerini yazmayın.
      </Notice>

      {!me?.settings.username ? (
        <Notice tone="info">
          Anonim kutuya yazmak için önce bir kullanıcı adı seçin.
        </Notice>
      ) : state.isPending ? (
        <Loading />
      ) : state.isError ? (
        <ErrorState error={state.error} onRetry={() => void state.refetch()} />
      ) : sent ? (
        <View style={{ gap: space.md }}>
          <Notice tone="success" title="Gönderildi">
            {`${sent} Seçilen mesajlar yayımlanabilir; gönderim, yayımlanacağı anlamına gelmez.`}
          </Notice>
          <Button label="Yeni mesaj yaz" variant="secondary" onPress={() => setSent(null)} />
        </View>
      ) : !state.data.canSend ? (
        <Notice tone="info">{state.data.problem ?? "Şu an anonim kutuya yazamazsınız."}</Notice>
      ) : (
        <View style={{ gap: space.md }}>
          <TextInput
            accessibilityLabel="Mesajınız"
            value={draft.text}
            onChangeText={draft.setText}
            placeholder="Söylemek istediğini buraya yaz…"
            placeholderTextColor={colors.muted}
            multiline
            textAlignVertical="top"
            style={styles.input}
            editable={!sending}
          />
          <Text style={[styles.counter, left < 0 && { color: colors.danger }]} accessibilityLiveRegion="polite">
            {left < 0 ? `${-left} karakter fazla` : `${left} karakter kaldı`}
          </Text>
          <Checkbox
            label="Mesajımın Eğlence ve Dedikodu bölümünde, adım olmadan, kısaltılarak veya düzenlenerek yayımlanabileceğini kabul ediyorum."
            checked={consent}
            onChange={setConsent}
          />
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <Button label="Anonim olarak gönder" onPress={() => void submit()} loading={sending} disabled={!consent || !draft.text.trim() || left < 0} />
        </View>
      )}

      {!me?.settings.username ? <Button label="Kullanıcı adı seç" onPress={() => go("/auth/username?returnTo=/anon")} /> : null}

      <Body muted>
        Anonim kutu, anonim olarak bize gönderebileceğin hikâye, anı, itiraf ve dedikodular içindir. Seçtiklerimiz Eğlence ve
        Dedikodu bölümünde adın olmadan yayımlanır ve herkes tarafından okunur. +18 ve siyasi içerikler, gerçek kişileri teşhir eden
        ya da kırıcı yazılar yayımlanmaz.
      </Body>
      <Button label="Kullanım şartları" variant="ghost" onPress={() => void WebBrowser.openBrowserAsync(`${SITE_ORIGIN}/kullanim-sartlari`)} />
    </Page>
  );
}

const styles = StyleSheet.create({
  banner: { backgroundColor: colors.night, borderRadius: radius.lg, padding: space.xl, gap: space.xs },
  bannerTitle: { fontFamily: fonts.displayBold, fontSize: 30, color: colors.onAccent },
  bannerText: { fontFamily: fonts.italic, fontSize: 20, color: colors.paper },
  input: {
    minHeight: 180,
    fontFamily: fonts.body,
    fontSize: 17,
    lineHeight: 25,
    color: colors.ink,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.md,
  },
  counter: { alignSelf: "flex-end", fontFamily: fonts.body, fontSize: 13, color: colors.muted },
});
