/** The panel guide for each duty (D-384), as the panel shows it. */
import { openInApp } from "@/lib/browser";
import { useState } from "react";
import { Text, View } from "react-native";
import { Stack } from "expo-router";
import { Body, Card } from "@/components/ui";
import { Chips, Section, ViewScreen } from "@/components/kit";
import { useView } from "@/lib/team";
import { space, type } from "@/theme";

type Block =
  | { kind: "p" | "note"; text: string }
  | { kind: "steps" | "list"; items: string[] }
  | { kind: "figure"; caption: string }
  | { kind: "flow"; steps: string[]; caption: string; loop?: string }
  | { kind: "timeline"; segments: { label: string; detail: string }[]; caption: string }
  | { kind: "compare"; items: { title: string; points: string[] }[] }
  | { kind: "links"; title: string; items: { label: string; href: string; note: string }[] };
type Guide = { keys: { key: string; title: string }[]; key: string | null; guide: { title: string; intro: string; sections: { id: string; title: string; who?: string; blocks: Block[] }[] } | null };

/** `**…**` marks a button or menu name in the guides. */
function plain(text: string): string {
  return text.replace(/\*\*(.+?)\*\*/g, "“$1”");
}

function BlockView({ block }: { block: Block }) {
  switch (block.kind) {
    case "p":
      return <Body>{plain(block.text)}</Body>;
    case "note":
      return <Body muted>{plain(block.text)}</Body>;
    case "steps":
      return <View style={{ gap: 4 }}>{block.items.map((item, index) => <Body key={index}>{`${index + 1}. ${plain(item)}`}</Body>)}</View>;
    case "list":
      return <View style={{ gap: 4 }}>{block.items.map((item, index) => <Body key={index}>{`• ${plain(item)}`}</Body>)}</View>;
    case "figure":
      return <Body muted>{plain(block.caption)}</Body>;
    case "flow":
      return <Body muted>{`${block.steps.map(plain).join(" → ")}${block.loop ? ` (geri: ${plain(block.loop)})` : ""}\n${plain(block.caption)}`}</Body>;
    case "timeline":
      return <View style={{ gap: 4 }}>{block.segments.map((segment, index) => <Body key={index}>{`${plain(segment.label)}: ${plain(segment.detail)}`}</Body>)}</View>;
    case "compare":
      return (
        <View style={{ gap: space.sm }}>
          {block.items.map((item, index) => (
            <Card key={index} style={{ gap: 4 }}>
              <Text style={type.name}>{plain(item.title)}</Text>
              {item.points.map((point, inner) => <Body key={inner}>{`• ${plain(point)}`}</Body>)}
            </Card>
          ))}
        </View>
      );
    case "links":
      return (
        <View style={{ gap: 4 }}>
          <Text style={type.name}>{block.title}</Text>
          {block.items.map((item) => (
            <Text key={item.href} style={[type.body, { textDecorationLine: "underline" }]} accessibilityRole="link" onPress={() => void openInApp(item.href)}>
              {`${item.label} — ${item.note}`}
            </Text>
          ))}
        </View>
      );
  }
}

export default function GuideScreen() {
  const [key, setKey] = useState<string | null>(null);
  const query = useView<Guide>("guide", { key });
  return (
    <>
      <Stack.Screen options={{ title: "Kullanım rehberi" }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            {data.keys.length > 1 ? <Chips options={data.keys.map((row) => ({ value: row.key, label: row.title }))} value={data.key} onChange={(next) => next && setKey(next)} /> : null}
            {data.guide ? (
              <>
                <Text style={type.display}>{data.guide.title}</Text>
                <Body muted>{plain(data.guide.intro)}</Body>
                {data.guide.sections.map((section) => (
                  <Section key={section.id} title={section.title}>
                    {section.who ? <Text style={type.meta}>{section.who}</Text> : null}
                    {section.blocks.map((block, index) => (
                      <BlockView key={index} block={block} />
                    ))}
                  </Section>
                ))}
              </>
            ) : (
              <Body muted>Size açık bir rehber yok.</Body>
            )}
          </>
        )}
      </ViewScreen>
    </>
  );
}
