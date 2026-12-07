/**
 * "İndirilen sayılar": the issues saved on this phone for offline reading,
 * how much room each takes, and a delete. Magazine pages are public, so the
 * list needs no account and survives a sign-out.
 */
import { useCallback, useState } from "react";
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { Stack, router, useFocusEffect } from "expo-router";
import { Trash2 } from "lucide-react-native";
import { Body, Empty, IconButton, Loading } from "@/components/ui";
import { formatBytes, type IssueManifest } from "@/lib/offline-issues";
import { deleteDownload, listDownloads } from "@/lib/offline-store";
import { colors, fonts, hitSize, space } from "@/theme";

export default function DownloadsScreen() {
  const [items, setItems] = useState<IssueManifest[] | null>(null);

  const reload = useCallback(async () => setItems(await listDownloads()), []);
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const total = (items ?? []).reduce((sum, item) => sum + item.totalBytes, 0);

  function remove(item: IssueManifest) {
    Alert.alert(`Sayı ${item.issue} silinsin mi?`, "Sayı bu telefondan kaldırılır.", [
      { text: "Vazgeç", style: "cancel" },
      {
        text: "Sil",
        style: "destructive",
        onPress: () => {
          deleteDownload(item.issue);
          void reload();
        },
      },
    ]);
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <Stack.Screen options={{ title: "İndirilen sayılar" }} />
      {items === null ? (
        <Loading />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.issue)}
          ListHeaderComponent={items.length > 0 ? <Body muted style={styles.total}>{`Toplam ${formatBytes(total)}`}</Body> : undefined}
          ListEmptyComponent={
            <Empty
              title="İndirilmiş sayı yok"
              body="Bir sayının sayfasındaki “Sayıyı indir” ile internet olmadan okumak için kaydedebilirsiniz."
              action={{ label: "Arşive git", onPress: () => router.push("/archive") }}
            />
          }
          renderItem={({ item }) => (
            <View style={styles.row}>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`Sayı ${item.issue}, ${item.title}, ${formatBytes(item.totalBytes)}`}
                onPress={() => router.push(`/issue/${item.issue}`)}
                style={{ flex: 1, gap: 2, minHeight: hitSize, justifyContent: "center" }}
              >
                <Text style={styles.title}>
                  Sayı {String(item.issue).padStart(2, "0")} · {item.title}
                </Text>
                <Text style={styles.meta}>
                  {item.pages} sayfa · {formatBytes(item.totalBytes)}
                  {item.missing.length > 0 ? ` · ${item.missing.length} görsel eksik` : ""}
                </Text>
              </Pressable>
              <IconButton label={`Sayı ${item.issue} indirmesini sil`} icon={<Trash2 color={colors.danger} size={20} />} onPress={() => remove(item)} />
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  total: { padding: space.lg },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  title: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
});
