import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { FinanceSubNav } from "@/modules/finance/components/FinanceSubNav";
import { getBudgetVsActualQuery } from "@/modules/finance/queries/finance-queries";
import { BudgetClient } from "@/modules/finance/components/BudgetClient";
import { EmptyState } from "@/components/shared/EmptyState";

export default async function FinanceBudgetPage() {
  const session = await requirePageSession(["finance.budget.view"]);
  const data = await getBudgetVsActualQuery();

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="الميزانية 2026/2027 مقابل الفعلي"
    >
      <FinanceSubNav />
      {!data ? (
        <EmptyState title="لا توجد سنة مالية مسجلة" />
      ) : (
        <BudgetClient
          fiscalYear={data.fiscalYear}
          lines={data.lines}
          mappings={data.mappings}
          canCloseYear={session.permissions.has("finance.year.close")}
        />
      )}
    </AppLayout>
  );
}
