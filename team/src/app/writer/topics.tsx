/**
 * Sayılar ve konular (D-261): each issue's windows, the writer's topics and
 * their decisions; a new topic for an open area, a revised one after the
 * editor asked for changes. Limits are the panel's: title 3–200, description
 * 10–2000, one topic per area.
 */
import { Stack } from "expo-router";
import { Text, View } from "react-native";
import { Body, Card, Notice } from "@/components/ui";
import { ActionForm, Expander, Section, StatusBadge, ViewScreen, formatDate } from "@/components/kit";
import { useView } from "@/lib/team";
import { periodLabel, TOPIC_STATUS_LABELS } from "@/lib/labels";
import type { IssueCard } from "@/components/team/types";
import { space, type } from "@/theme";

type Topics = { allowed: boolean; anyArea: boolean; running: IssueCard[]; past: IssueCard[] };

export default function WriterTopics() {
  const query = useView<Topics>("writer.topics");
  return (
    <>
      <Stack.Screen options={{ title: "Sayılar ve konular" }} />
      <ViewScreen query={query}>
        {(data) =>
          !data.allowed ? (
            <Notice>Konu önermek için etkin bir yazarlık gerekir.</Notice>
          ) : (
            <>
              <Section title="Süren sayılar">
                {data.running.length === 0 ? <Body muted>Şu an konu ya da teslim dönemi süren bir sayı yok.</Body> : null}
                {data.running.map((card) => (
                  <IssueBlock key={card.issue.id} card={card} />
                ))}
              </Section>
              {data.past.length > 0 ? (
                <Section title="Geçmiş sayılar">
                  {data.past.map((card) => (
                    <IssueBlock key={card.issue.id} card={card} past />
                  ))}
                </Section>
              ) : null}
            </>
          )
        }
      </ViewScreen>
    </>
  );
}

function IssueBlock({ card, past }: { card: IssueCard; past?: boolean }) {
  const topicOpen = card.periods.topic.state === "open";
  return (
    <Card style={{ gap: space.md }}>
      <View style={{ gap: 2 }}>
        <Text style={type.heading}>{`Sayı ${card.issue.number}${card.issue.title ? ` · ${card.issue.title}` : ""}`}</Text>
        <Text style={type.meta}>{`Konu dönemi: ${periodLabel(card.periods.topic.state)} · ${formatDate(card.periods.topic.opensAt, true)} – ${formatDate(card.periods.topic.closesAt, true)}`}</Text>
        <Text style={type.meta}>{`Teslim dönemi: ${periodLabel(card.periods.submission.state)} · ${formatDate(card.periods.submission.opensAt, true)} – ${formatDate(card.periods.submission.closesAt, true)}`}</Text>
      </View>
      <StatusBadge status={card.stage} />
      <Body muted>{card.stageText}</Body>
      {card.proposals.map((proposal) => (
        <View key={proposal.id} style={{ gap: space.xs, paddingTop: space.sm }}>
          <Text style={type.name}>{proposal.title}</Text>
          <Text style={type.meta}>{`${proposal.category ?? "Alan yok"} · ${TOPIC_STATUS_LABELS[proposal.status] ?? proposal.status} · sürüm ${proposal.version}`}</Text>
          <Body>{proposal.description}</Body>
          {proposal.editorNote ? <Notice tone={proposal.status === "rejected" ? "danger" : "warning"} title="Editör notu">{proposal.editorNote}</Notice> : null}
          {!past && proposal.status === "revision_requested" && card.mayResubmit ? (
            <Expander title="Konuyu düzenleyip yeniden gönder" initiallyOpen>
              <ActionForm
                action="writer.reviseTopic"
                hidden={{ proposalId: proposal.id, version: proposal.version }}
                initial={{ title: proposal.title, description: proposal.description, category: proposal.category }}
                fields={[
                  { name: "title", label: "Konu başlığı", max: 200, required: true },
                  { name: "description", label: "Açıklama", kind: "multiline", max: 2000, required: true },
                  ...(card.areas.length > 1 ? [{ name: "category", label: "Alan", kind: "choice" as const, options: card.areas.map((area) => ({ value: area, label: area })) }] : []),
                ]}
                submitLabel="Yeniden gönder"
              />
            </Expander>
          ) : null}
        </View>
      ))}
      {!past && topicOpen && card.canProposeMore && card.openAreas.length > 0 ? (
        <Expander title="Yeni konu öner" initiallyOpen={card.proposals.length === 0}>
          <ActionForm
            action="writer.submitTopic"
            hidden={{ issueId: card.issue.id }}
            initial={{ category: card.openAreas.length === 1 ? card.openAreas[0] : "" }}
            fields={[
              { name: "title", label: "Konu başlığı", max: 200, required: true, hint: "3–200 karakter" },
              { name: "description", label: "Açıklama", kind: "multiline", max: 2000, required: true, hint: "10–2000 karakter: ne anlatacağınızı kısaca yazın." },
              { name: "category", label: "Alan", kind: "choice", options: card.openAreas.map((area) => ({ value: area, label: area })), required: true },
            ]}
            submitLabel="Konuyu gönder"
            resetOnDone
          />
        </Expander>
      ) : null}
    </Card>
  );
}
