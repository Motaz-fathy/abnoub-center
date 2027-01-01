import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { FinanceSubNav } from "@/modules/finance/components/FinanceSubNav";
import {
  getBudgetVsActualQuery,
  listAccountsWithBalancesQuery,
  listActivitiesQuery,
  listVouchersQuery,
} from "@/modules/finance/queries/finance-queries";
import { VouchersClient } from "@/modules/finance/components/VouchersClient";

export default async function FinanceVouchersPage() {
  const session = await requirePageSession(["finance.voucher.view"]);
  const [data, budget, accounts, activitiesData] = await Promise.all([
    listVouchersQuery(),
    getBudgetVsActualQuery(),
    listAccountsWithBalancesQuery(),
    listActivitiesQuery(),
  ]);

  const expenseLines = (budget?.lines ?? [])
    .filter((l) => l.type !== "INCOME")
    .map((l) => ({ id: l.id, code: l.code, name: l.name }));

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="أذون الصرف"
    >
      <FinanceSubNav />
      <VouchersClient
        items={data.items}
        expenseLines={expenseLines}
        accounts={accounts.map((a) => ({ id: a.id, name: a.name }))}
        activities={activitiesData.items.map((a) => ({
          id: a.id,
          name: a.name,
          budgetLineId: a.budgetLineId,
        }))}
        canCreate={session.permissions.has("finance.voucher.create")}
        canReverse={session.permissions.has("finance.receipt.reverse")}
      />
    </AppLayout>
  );
}
