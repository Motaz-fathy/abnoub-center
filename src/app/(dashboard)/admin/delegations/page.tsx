import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { listDelegationsQuery } from "@/modules/admin/queries/admin-queries";
import { DelegationsClient } from "@/modules/admin/components/DelegationsClient";

export default async function DelegationsPage() {
  const session = await requirePageSession([
    "delegations.approval.view",
    "delegations.approval.manage",
  ]);
  const data = await listDelegationsQuery();

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="تفويضات الاعتماد"
    >
      <DelegationsClient
        items={data.items}
        activeUsers={data.activeUsers}
        currentUserId={session.user.id}
        canManage={session.permissions.has("delegations.approval.manage")}
      />
    </AppLayout>
  );
}
