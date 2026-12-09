/**
 * "Sayıyı indir" on an issue's page: saves the whole issue, pictures
 * included, for reading without a connection. Shows progress, what it uses
 * on the phone, pictures it could not save, and a delete.
 */
import { readsOnWeb } from "@/lib/web-issues";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Text, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "@/api/client";
import type { ReaderPayload } from "@/api/magazine-types";
import { Body, Button, Card, Notice } from "@/components/ui";
import { formatBytes, type IssueManifest } from "@/lib/offline-issues";
import { DownloadError, deleteDownload, downloadIssue, readManifest, type DownloadProgress } from "@/lib/offline-store";
import { colors, space, type } from "@/theme";

export function IssueDownload({ issue }: { issue: number }) {
  // Issues read through the web reader are never downloaded (D-412)
  if (readsOnWeb(issue)) return null;
  return <IssueDownloadInner issue={issue} />;
}

function IssueDownloadInner({ issue }: { issue: number }) {
  const client = useQueryClient();
  const [manifest, setManifest] = useState<IssueManifest | null>(null);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const reload = useCallback(async () => setManifest(await readManifest(issue)), [issue]);

  useEffect(() => {
    let cancelled = false;
    readManifest(issue).then((found) => {
      if (!cancelled) setManifest(found);
    });
    return () => {
      cancelled = true;
      abort.current?.abort();
    };
  }, [issue]);

  async function start() {
    setError(null);
    const controller = new AbortController();
    abort.current = controller;
    setProgress({ done: 0, total: 0 });
    try {
      // Always the server's current payload, never an offline copy
      const payload = await api<ReaderPayload>(`/magazine/issues/${issue}/reader`, { signal: controller.signal });
      const saved = await downloadIssue(payload, setProgress, controller.signal);
      setManifest(saved);
      // The reader now opens the saved copy
      void client.invalidateQueries({ queryKey: ["magazine", "reader", issue] });
    } catch (caught) {
      if (caught instanceof DownloadError) {
        if (caught.reason !== "cancelled") setError(caught.message);
      } else {
        setError(errorMessage(caught));
      }
      await reload();
    } finally {
      abort.current = null;
      setProgress(null);
    }
  }

  function remove() {
    Alert.alert("İndirilen sayı silinsin mi?", "Sayı bu telefondan kaldırılır; internete bağlıyken okumaya devam edebilirsiniz.", [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Sil",
        style: "destructive",
        onPress: () => {
          deleteDownload(issue);
          setManifest(null);
          void client.invalidateQueries({ queryKey: ["magazine", "reader", issue] });
        },
      },
    ]);
  }

  if (progress) {
    const percent = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
    return (
      <Card>
        <Text style={type.heading} accessibilityLiveRegion="polite">
          İndiriliyor… {progress.total > 0 ? `${progress.done}/${progress.total} (%${percent})` : ""}
        </Text>
        <View
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: percent }}
          style={{ height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: "hidden" }}
        >
          <View style={{ width: `${percent}%`, height: 6, backgroundColor: colors.wine }} />
        </View>
        <Button label="Durdur" variant="secondary" compact onPress={() => abort.current?.abort()} />
      </Card>
    );
  }

  return (
    <Card>
      {manifest ? (
        <View style={{ gap: space.sm }}>
          <Text style={type.heading}>Bu telefona indirildi</Text>
          <Body muted>
            {manifest.pages} sayfa · {formatBytes(manifest.totalBytes)} · {new Date(manifest.savedAt).toLocaleDateString("tr-TR")}
          </Body>
          {manifest.missing.length > 0 ? (
            <Notice tone="warning">{`${manifest.missing.length} görsel indirilemedi; bunlar yalnızca internete bağlıyken görünür.`}</Notice>
          ) : null}
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <Button label="Yeniden indir" variant="secondary" compact onPress={() => void start()} style={{ flex: 1 }} />
            <Button label="Sil" variant="danger" compact onPress={remove} style={{ flex: 1 }} />
          </View>
        </View>
      ) : (
        <View style={{ gap: space.sm }}>
          <Body muted>Sayıyı indirirseniz internet olmadan da bütün sayfalarıyla okuyabilirsiniz.</Body>
          <Button label="Sayıyı indir" variant="secondary" onPress={() => void start()} />
        </View>
      )}
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </Card>
  );
}
