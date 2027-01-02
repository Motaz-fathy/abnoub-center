import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { WorkSubNav } from "@/modules/work/components/WorkSubNav";
import { listMeetingsWithDecisionsQuery } from "@/modules/work/queries/work-queries";
import { MeetingsClient } from "@/modules/work/components/MeetingsClient";

export default async function WorkMeetingsPage() {
  const session = await requirePageSession([
    "work.meeting.view",
    "work.meeting.manage",
    "work.task.view",
  ]);
  const data = await listMeetingsWithDecisionsQuery();

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="اجتماعات مجلس الإدارة والقرارات"
    >
      <WorkSubNav />
      <MeetingsClient
        meetings={data.meetings}
        activeUsers={data.activeUsers}
        canManageMeetings={session.permissions.has("work.meeting.manage")}
        canCreateDecisions={session.permissions.has("work.decision.create")}
        canCreateTasks={
          session.permissions.has("work.task.create") ||
          session.permissions.has("work.task.assign")
        }
      />
    </AppLayout>
  );
}
