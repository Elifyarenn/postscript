/** E-posta kuyruğu (D-269): what is waiting or failed, retry one, send the queue now. */
import { useState } from "react";
import { Text } from "react-native";
import { Stack } from "expo-router";
import { Body, Card, Notice } from "@/components/ui";
import { ActionButton, Chips, KeyValue, StatusBadge, ViewScreen, formatDate } from "@/components/kit";
import { useView } from "@/lib/team";
import { space, type } from "@/theme";

type Job = { id: string; kind: string; recipient: string; subject: string; status: string; attempts: number; maxAttempts: number; lastError: string | null; nextAttemptAt: string | null; sentAt: string | null; createdAt: string; purged: boolean };
type Queue = { filter: string; overview: { totals: Record<string, number>; jobs: Job[] }; drafts: { kind: string; total: number; oldest: string }[]; retentionDays: number };

export default function MailQueue() {
  const [filter, setFilter] = useState<string | null>(null);
  const query = useView<Queue>("editor.mail", { filter });
  return (
    <>
      <Stack.Screen options={{ title: "E-posta kuyruğu" }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            <Card style={{ gap: space.xs }}>
              <KeyValue label="Bekleyen" value={String(data.overview.totals.pending ?? 0)} />
              <KeyValue label="Gönderiliyor" value={String(data.overview.totals.processing ?? 0)} />
              <KeyValue label="Gönderildi" value={String(data.overview.totals.sent ?? 0)} />
              <KeyValue label="Başarısız" value={String(data.overview.totals.failed ?? 0)} />
            </Card>
            <ActionButton action="mail.processMailQueue" fields={{}} label="Kuyruğu şimdi gönder" variant="primary" />
            {data.drafts.length > 0 ? (
              <Notice title="Hazırlanan toplu e-postalar">{data.drafts.map((draft) => `${draft.kind}: ${draft.total}`).join("\n")}</Notice>
            ) : null}
            <Chips
              options={[
                { value: "attention", label: "İlgi bekleyen" },
                { value: "sent", label: "Gönderilen" },
                { value: "all", label: "Tümü" },
              ]}
              value={data.filter}
              onChange={setFilter}
            />
            <Body muted>{`Kayıtlar ${data.retentionDays} gün saklanır.`}</Body>
            {data.overview.jobs.map((job) => (
              <Card key={job.id} style={{ gap: space.xs }}>
                <Text style={type.heading}>{job.purged ? "(içerik silindi)" : job.subject}</Text>
                <Text style={type.meta}>{`${job.kind} · ${job.recipient} · ${formatDate(job.createdAt, true)} · deneme ${job.attempts}/${job.maxAttempts}`}</Text>
                <StatusBadge status={job.status} />
                {job.lastError ? <Body muted>{job.lastError}</Body> : null}
                {job.status === "failed" ? <ActionButton action="mail.retryMailJob" fields={{ jobId: job.id }} label="Yeniden dene" compact /> : null}
              </Card>
            ))}
          </>
        )}
      </ViewScreen>
    </>
  );
}
