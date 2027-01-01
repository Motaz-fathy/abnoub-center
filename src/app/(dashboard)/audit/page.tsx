import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { listAuditLogsQuery } from "@/modules/admin/queries/admin-queries";
import { AuditClient } from "@/modules/admin/components/AuditClient";

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string; entityType?: string; page?: string }>;
}) {
  const session = await requirePageSession([
    "audit.log.view_all",
    "audit.log.view_technical",
    "audit.log.view_department",
  ]);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);

  const data = await listAuditLogsQuery(session, {
    action: sp.action,
    entityType: sp.entityType,
    page,
    pageSize: 20,
  });

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="سجل التدقيق"
    >
      <AuditClient
        items={data.items}
        total={data.total}
        page={data.page}
        pageSize={data.pageSize}
      />
    </AppLayout>
  );
}
