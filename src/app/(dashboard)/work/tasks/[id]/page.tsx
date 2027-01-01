import { notFound } from "next/navigation";
import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { WorkSubNav } from "@/modules/work/components/WorkSubNav";
import { getTaskDetailQuery } from "@/modules/work/queries/work-queries";
import { TaskDetailClient } from "@/modules/work/components/TaskDetailClient";

export default async function TaskDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requirePageSession(["work.task.view"]);
  const { id } = await params;
  const detail = await getTaskDetailQuery(id);
  if (!detail) notFound();

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title={`المهمة: ${detail.task.title}`}
    >
      <WorkSubNav />
      <TaskDetailClient
        task={detail.task}
        comments={detail.comments}
        currentUserId={session.user.id}
        permissions={Array.from(session.permissions)}
      />
    </AppLayout>
  );
}
