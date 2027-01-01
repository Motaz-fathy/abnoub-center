import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { WorkSubNav } from "@/modules/work/components/WorkSubNav";
import { listTasksQuery } from "@/modules/work/queries/work-queries";
import { TasksBoardClient } from "@/modules/work/components/TasksBoardClient";

export default async function WorkTasksPage() {
  const session = await requirePageSession(["work.task.view"]);
  const data = await listTasksQuery();

  const canCreate =
    session.permissions.has("work.task.create") || session.permissions.has("work.task.assign");

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="العمل والقرارات — المهام"
    >
      <WorkSubNav />
      <TasksBoardClient
        items={data.items}
        activeUsers={data.activeUsers}
        currentUserId={session.user.id}
        canCreate={canCreate}
      />
    </AppLayout>
  );
}
