import { guardPanel } from "@/lib/auth/guard";
import { listAllAnnouncements, mayManageAnnouncements, readReport } from "@/services/announcements";
import { readCsrfToken } from "@/lib/csrf";
import { PageHeader } from "@/components/ui";
import { AnnouncementsAdminPanel } from "@/components/announcements-admin";
import { createAnnouncementAction, deleteAnnouncementAction, publishAnnouncementAction, updateAnnouncementAction } from "../actions";

export const metadata = { title: "Duyurular" };

export default async function EditorAnnouncementsPage({
  searchParams,
}: {
  searchParams: Promise<{ report?: string }>;
}) {
  // Every editor reads the list; writing it is the main editor's and the admins' (D-414)
  const { user } = await guardPanel("editor");
  const csrfToken = (await readCsrfToken()) ?? "";
  const { report } = await searchParams;

  const canManage = await mayManageAnnouncements({ ...user });
  const announcements = await listAllAnnouncements({ ...user });
  const reportRows = report && canManage ? await readReport({ ...user }, report) : null;

  return (
    <>
      <PageHeader title="Duyurular" description={canManage ? "Yazarlara ve ekibe duyuru yayınlayın." : "Ekibe yayımlanan duyurular. Duyuruları yönetici ve ana editör yazar."} />

      <AnnouncementsAdminPanel
        csrfToken={csrfToken}
        actions={{
          create: createAnnouncementAction,
          publish: publishAnnouncementAction,
          update: updateAnnouncementAction,
          remove: deleteAnnouncementAction,
        }}
        canManage={canManage}
        reportBasePath="/editor/announcements"
        announcements={announcements}
        reportRows={reportRows}
      />
    </>
  );
}