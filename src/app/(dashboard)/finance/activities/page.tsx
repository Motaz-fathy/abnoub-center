import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { FinanceSubNav } from "@/modules/finance/components/FinanceSubNav";
import { listActivitiesQuery } from "@/modules/finance/queries/finance-queries";
import { ActivitiesClient } from "@/modules/finance/components/ActivitiesClient";

export default async function FinanceActivitiesPage() {
  const session = await requirePageSession(["finance.budget.view"]);
  const data = await listActivitiesQuery();

  const canEdit =
    session.permissions.has("finance.voucher.approve_final") ||
    session.permissions.has("finance.voucher.review_director") ||
    session.permissions.has("finance.voucher.review_treasurer");

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="خطط الأنشطة السنوية"
    >
      <FinanceSubNav />
      <ActivitiesClient
        allocationLines={data.allocationLines}
        items={data.items}
        canEdit={canEdit}
      />
    </AppLayout>
  );
}
