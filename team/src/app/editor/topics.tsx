/**
 * Konu önerileri (D-271, D-273): one issue's proposals, filtered by state.
 * A decision carries the proposal's version, so two editors deciding at once
 * cannot overwrite each other; the author is told by e-mail.
 */
import { useState } from "react";
import { Text, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { Body, Card, Notice } from "@/components/ui";
import { ActionForm, Chips, Expander, StatusBadge, ViewScreen, formatDate } from "@/components/kit";
import { useView } from "@/lib/team";
import { TOPIC_STATUS_LABELS, periodLabel } from "@/lib/labels";
import type { Periods } from "@/components/team/types";
import { space, type } from "@/theme";

type Proposal = {
  proposal: { id: string; title: string; description: string | null; category: string | null; status: string; version: number; editorNote: string | null; decidedAt: string | null; submittedAt: string | null; articleId: string | null };
  issueNumber: number;
  authorName: string | null;
  authorPenName: string | null;
  authorInactive: boolean;
  events: { id: string; kind?: string; note: string | null; createdAt: string; actorName?: string | null }[];
};
type Topics = { issues: { id: string; number: number }[]; issue: { id: string; number: number; title: string | null; periods: Periods } | null; status: string | null; proposals: Proposal[] };

const STATUSES = ["submitted", "revision_requested", "accepted", "rejected"];

export default function EditorTopics() {
  const params = useLocalSearchParams<{ sayi?: string }>();
  const [sayi, setSayi] = useState<string | null>(params.sayi ?? null);
  const [durum, setDurum] = useState<string | null>(null);
  const query = useView<Topics>("editor.topics", { sayi, durum });
  return (
    <>
      <Stack.Screen options={{ title: "Konu önerileri" }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            <Chips options={data.issues.map((issue) => ({ value: String(issue.number), label: `Sayı ${issue.number}` }))} value={data.issue ? String(data.issue.number) : null} onChange={setSayi} />
            <Chips options={STATUSES.map((value) => ({ value, label: TOPIC_STATUS_LABELS[value] ?? value }))} value={data.status} onChange={setDurum} />
            {data.issue ? <Body muted>{`Konu dönemi: ${periodLabel(data.issue.periods.topic.state)}`}</Body> : null}
            {data.proposals.length === 0 ? <Body muted>Öneri yok.</Body> : null}
            {data.proposals.map((row) => (
              <ProposalCard key={row.proposal.id} row={row} />
            ))}
          </>
        )}
      </ViewScreen>
    </>
  );
}

function ProposalCard({ row }: { row: Proposal }) {
  const { proposal } = row;
  const decidable = proposal.status === "submitted";
  return (
    <Card style={{ gap: space.sm }}>
      <Text style={type.heading}>{proposal.title}</Text>
      <Text style={type.meta}>{`${row.authorPenName ?? row.authorName ?? "?"} · ${proposal.category ?? "Alan yok"} · ${formatDate(proposal.submittedAt, true)}`}</Text>
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <StatusBadge status={proposal.status} label={TOPIC_STATUS_LABELS[proposal.status] ?? proposal.status} />
      </View>
      {row.authorInactive ? <Notice tone="warning">Yazar artık etkin değil.</Notice> : null}
      {proposal.description ? <Body>{proposal.description}</Body> : null}
      {proposal.editorNote ? <Notice title="Editör notu">{proposal.editorNote}</Notice> : null}
      {decidable ? (
        <ActionForm
          action="editor.decideTopic"
          hidden={{ proposalId: proposal.id, version: String(proposal.version) }}
          fields={[
            {
              name: "decision",
              label: "Karar",
              kind: "choice",
              required: true,
              options: [
                { value: "accept", label: "Kabul" },
                { value: "revision", label: "Revizyon" },
                { value: "reject", label: "Ret" },
              ],
            },
            { name: "note", label: "Yazara not", kind: "multiline", hint: "Revizyon ve retle e-postada yazara gider." },
          ]}
          submitLabel="Kararı kaydet"
        />
      ) : proposal.status === "accepted" || proposal.status === "rejected" ? (
        <Expander title="Kararı geri al">
          <ActionForm
            action="editor.reopenTopic"
            hidden={{ proposalId: proposal.id, version: String(proposal.version) }}
            fields={[{ name: "note", label: "Gerekçe", kind: "multiline" }]}
            submitLabel="Yeniden aç"
            confirm="Öneri yeniden karar bekler duruma döner."
          />
        </Expander>
      ) : null}
      {row.events.length > 0 ? (
        <Expander title="Geçmiş">
          {row.events.map((event) => (
            <Text key={event.id} style={type.small}>{`${formatDate(event.createdAt, true)} · ${event.kind === "resubmitted" ? "Yeniden gönderildi" : (TOPIC_STATUS_LABELS[event.kind ?? ""] ?? event.kind)} · ${event.actorName ?? ""}${event.note ? ` — ${event.note}` : ""}`}</Text>
          ))}
        </Expander>
      ) : null}
    </Card>
  );
}
