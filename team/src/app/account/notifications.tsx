/**
 * Team notifications on this phone (D-409): the device switch, the OS
 * permission, and the four Team categories. These switches are Team's own;
 * the reader app's choices are not touched.
 */
import { useEffect, useState } from "react";
import { Switch, Text, View } from "react-native";
import { Stack } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { Body, Button, Card, ErrorState, Loading, Notice, Page } from "@/components/ui";
import { messageOf } from "@/components/kit";
import { disablePush, enablePush, openSystemSettings, pushPermission, pushSwitchState, type PushPermission } from "@/lib/push";
import { colors, space, type } from "@/theme";

type Prefs = { team_work: boolean; team_documents: boolean; team_announcements: boolean; team_admin: boolean };
const LABELS: { key: keyof Prefs; title: string; body: string }[] = [
  { key: "team_work", title: "İş akışı", body: "Konu kararları, editör notları, inceleme ve yayın adımları, sayı dönemleri" },
  { key: "team_documents", title: "Sözleşme ve belgeler", body: "İmzalı kopya doğrulama ve ret, belge hazırlığı" },
  { key: "team_announcements", title: "Duyurular", body: "Ekip duyuruları ve onay bekleyenler" },
  { key: "team_admin", title: "Yönetim", body: "Başvurular, çizimler, içerik bildirimleri (yöneticiler)" },
];
const KEY = ["team-push-preferences"];

export default function NotificationSettings() {
  const queryClient = useQueryClient();
  const prefs = useQuery({ queryKey: KEY, queryFn: () => api<{ preferences: Prefs }>("/me/push-preferences", { query: { app: "team" } }) });
  const [permission, setPermission] = useState<PushPermission>("undetermined");
  const [device, setDevice] = useState<{ on: boolean; pendingOff: boolean } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void pushPermission().then(setPermission);
    void pushSwitchState().then(setDevice);
  }, []);

  if (prefs.isPending) return <Loading />;
  if (prefs.isError) return <ErrorState error={prefs.error} onRetry={() => void prefs.refetch()} />;

  const save = async (next: Prefs) => {
    setError(null);
    queryClient.setQueryData(KEY, { preferences: next });
    try {
      await api("/me/push-preferences", { method: "PUT", query: { app: "team" }, body: next });
    } catch (caught) {
      setError(caught);
      await queryClient.invalidateQueries({ queryKey: KEY });
    }
  };

  const on = device?.on === true && permission === "granted";
  return (
    <>
      <Stack.Screen options={{ title: "Bildirimler" }} />
      <Page>
        <Card style={{ gap: space.sm }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
            <View style={{ flex: 1 }}>
              <Text style={type.heading}>Bu telefonda bildirimler</Text>
              <Body muted>{permission === "denied" ? "Telefon ayarlarında kapalı." : permission === "unavailable" ? "Bu cihaz bildirim alamıyor (emülatör)." : on ? "Açık" : "Kapalı"}</Body>
            </View>
            <Switch
              value={on}
              disabled={busy || permission === "unavailable"}
              trackColor={{ true: colors.wine }}
              onValueChange={async (next) => {
                setBusy(true);
                setError(null);
                try {
                  if (next) setPermission(await enablePush());
                  else await disablePush();
                  setDevice(await pushSwitchState());
                } catch (caught) {
                  setError(caught);
                } finally {
                  setBusy(false);
                }
              }}
              accessibilityLabel="Bu telefonda bildirimler"
            />
          </View>
          {permission === "denied" ? <Button label="Telefon ayarlarını aç" variant="secondary" onPress={openSystemSettings} /> : null}
          {device?.pendingOff ? <Notice tone="warning">Kapatma sunucuya henüz iletilemedi; bağlantı gelince yeniden denenecek.</Notice> : null}
        </Card>
        {error ? <Notice tone="danger">{messageOf(error)}</Notice> : null}
        <Text style={type.title}>Bildirim türleri</Text>
        <Body muted>Kilit ekranında yalnızca genel bir başlık görünür; ayrıntı uygulamanın içindedir.</Body>
        {LABELS.map((row) => (
          <Card key={row.key} style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
            <View style={{ flex: 1 }}>
              <Text style={type.heading}>{row.title}</Text>
              <Body muted>{row.body}</Body>
            </View>
            <Switch
              value={prefs.data.preferences[row.key]}
              trackColor={{ true: colors.wine }}
              onValueChange={(next) => void save({ ...prefs.data.preferences, [row.key]: next })}
              accessibilityLabel={row.title}
            />
          </Card>
        ))}
      </Page>
    </>
  );
}
