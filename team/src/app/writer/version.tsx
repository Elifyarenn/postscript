/** One saved version of an article next to the one before it. */
import { Text } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { Body } from "@/components/ui";
import { Section, TextBlock, ViewScreen, formatDate } from "@/components/kit";
import { useView } from "@/lib/team";
import { type } from "@/theme";

type VersionRow = { version: number; bodyMarkdown: string; changeNote: string | null; changedByName: string | null; createdAt: string };
type Version = { article: { id: string; title: string }; version: VersionRow; previous: VersionRow | null };

export default function VersionScreen() {
  const { id, version, staff } = useLocalSearchParams<{ id: string; version: string; staff?: string }>();
  const query = useView<Version>(staff ? "editor.articleVersion" : "writer.articleVersion", { id, version });
  return (
    <>
      <Stack.Screen options={{ title: `Sürüm ${version}` }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            <Text style={type.title}>{data.article.title}</Text>
            <Body muted>{`${data.version.changedByName ?? ""} · ${formatDate(data.version.createdAt, true)}${data.version.changeNote ? ` · ${data.version.changeNote}` : ""}`}</Body>
            <Section title={`Sürüm ${data.version.version}`}>
              <TextBlock text={data.version.bodyMarkdown} />
            </Section>
            {data.previous ? (
              <Section title={`Önceki: sürüm ${data.previous.version}`}>
                <TextBlock text={data.previous.bodyMarkdown} />
              </Section>
            ) : null}
          </>
        )}
      </ViewScreen>
    </>
  );
}
