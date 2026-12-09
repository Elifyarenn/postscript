/**
 * One saved version of an article next to the one before it. "Karşılaştır"
 * shows the change line by line (added / removed, with a text label as well
 * as colour for VoiceOver and colour-blind readers); "Tam metin" both whole
 * texts (D-413).
 */
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { Body } from "@/components/ui";
import { Chips, Section, TextBlock, ViewScreen, formatDate } from "@/components/kit";
import { useView } from "@/lib/team";
import { diffLines, diffSummary } from "@/lib/diff";
import { colors, fonts, radius, space, type } from "@/theme";

type VersionRow = { version: number; bodyMarkdown: string; changeNote: string | null; changedByName: string | null; createdAt: string };
type Version = { article: { id: string; title: string }; version: VersionRow; previous: VersionRow | null };

export default function VersionScreen() {
  const { id, version, staff } = useLocalSearchParams<{ id: string; version: string; staff?: string }>();
  const query = useView<Version>(staff ? "editor.articleVersion" : "writer.articleVersion", { id, version });
  const [mode, setMode] = useState<"diff" | "full">("diff");
  return (
    <>
      <Stack.Screen options={{ title: `Sürüm ${version}` }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            <Text style={type.title}>{data.article.title}</Text>
            <Body muted>{`${data.version.changedByName ?? ""} · ${formatDate(data.version.createdAt, true)}${data.version.changeNote ? ` · ${data.version.changeNote}` : ""}`}</Body>
            {data.previous ? (
              <Chips
                value={mode}
                onChange={(next) => setMode(next ?? mode)}
                options={[
                  { value: "diff" as const, label: "Karşılaştır" },
                  { value: "full" as const, label: "Tam metin" },
                ]}
              />
            ) : null}
            {data.previous && mode === "diff" ? (
              <Comparison before={data.previous} after={data.version} />
            ) : (
              <>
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
          </>
        )}
      </ViewScreen>
    </>
  );
}

function Comparison({ before, after }: { before: VersionRow; after: VersionRow }) {
  const lines = useMemo(() => diffLines(before.bodyMarkdown, after.bodyMarkdown), [before.bodyMarkdown, after.bodyMarkdown]);
  const { added, removed } = diffSummary(lines);
  return (
    <Section title={`Sürüm ${before.version} → ${after.version}`}>
      <Body muted>{added + removed === 0 ? "Metin değişmemiş." : `${added} satır eklendi, ${removed} satır çıkarıldı.`}</Body>
      <View style={{ gap: 2 }}>
        {lines.map((line, index) =>
          line.kind === "same" ? (
            <Text key={index} selectable style={[type.body, { paddingHorizontal: space.sm }]}>
              {line.text || " "}
            </Text>
          ) : (
            <Text
              key={index}
              selectable
              accessibilityLabel={`${line.kind === "added" ? "Eklendi" : "Çıkarıldı"}: ${line.text}`}
              style={[
                type.body,
                {
                  paddingHorizontal: space.sm,
                  borderRadius: radius.sm,
                  backgroundColor: line.kind === "added" ? "#DCEBD5" : "#F3D6D6",
                  color: colors.ink,
                  textDecorationLine: line.kind === "removed" ? "line-through" : "none",
                },
              ]}
            >
              <Text style={{ fontFamily: fonts.bodySemi }}>{line.kind === "added" ? "+ " : "− "}</Text>
              {line.text || " "}
            </Text>
          ),
        )}
      </View>
    </Section>
  );
}
