/** Yazarlık başvuruları, editör aşaması (admins in the editor panel). */
import { Text } from "react-native";
import { Stack } from "expo-router";
import { Body, Card } from "@/components/ui";
import { ActionForm, KeyValue, ViewScreen, formatDate } from "@/components/kit";
import { useView } from "@/lib/team";
import { space, type } from "@/theme";

export type Application = {
  id: string;
  status: string;
  note: string | null;
  reviewNote: string | null;
  submittedAt: string;
  applicantName: string | null;
  applicantEmail: string | null;
  applicantPhone: string | null;
  engagement: string | null;
  interestAreas: string[] | null;
  hasExperience: boolean | null;
  experience: string | null;
  editorName: string | null;
  editorReviewedAt: string | null;
};

export function ApplicationDetails({ item }: { item: Application }) {
  return (
    <>
      <Text style={type.heading}>{item.applicantName ?? "?"}</Text>
      <Text style={type.meta}>{`${item.applicantEmail ?? ""}${item.applicantPhone ? ` · ${item.applicantPhone}` : ""} · ${formatDate(item.submittedAt)}`}</Text>
      {item.interestAreas?.length ? <KeyValue label="İlgi alanları" value={item.interestAreas.join(", ")} /> : null}
      {item.engagement ? <KeyValue label="Katılım" value={item.engagement} /> : null}
      {item.hasExperience !== null ? <KeyValue label="Deneyim" value={item.hasExperience ? (item.experience ?? "Var") : "Yok"} /> : null}
      {item.note ? <Body>{item.note}</Body> : null}
      {item.editorName ? <Body muted>{`Editör: ${item.editorName} · ${formatDate(item.editorReviewedAt)}${item.reviewNote ? ` · ${item.reviewNote}` : ""}`}</Body> : null}
    </>
  );
}

export default function EditorApplications() {
  const query = useView<{ applications: Application[] }>("editor.applications");
  return (
    <>
      <Stack.Screen options={{ title: "Başvurular (editör)" }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            {data.applications.length === 0 ? <Body muted>Bekleyen başvuru yok.</Body> : null}
            {data.applications.map((item) => (
              <Card key={item.id} style={{ gap: space.sm }}>
                <ApplicationDetails item={item} />
                <ActionForm
                  action="editor.editorApproveApplication"
                  hidden={{ applicationId: item.id }}
                  fields={[{ name: "note", label: "Not", kind: "multiline" }]}
                  submitLabel="Onayla, yöneticiye gönder"
                />
                <ActionForm
                  action="editor.editorRejectApplication"
                  hidden={{ applicationId: item.id }}
                  fields={[{ name: "note", label: "Ret gerekçesi", kind: "multiline", required: true }]}
                  submitLabel="Reddet"
                  danger
                  confirm="Başvuru reddedilir ve başvurana bildirilir."
                />
              </Card>
            ))}
          </>
        )}
      </ViewScreen>
    </>
  );
}
