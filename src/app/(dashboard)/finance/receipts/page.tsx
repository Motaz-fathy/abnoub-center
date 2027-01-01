import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { FinanceSubNav } from "@/modules/finance/components/FinanceSubNav";
import {
  getBudgetVsActualQuery,
  listAccountsWithBalancesQuery,
  listReceiptsQuery,
} from "@/modules/finance/queries/finance-queries";
import { ReceiptsClient } from "@/modules/finance/components/ReceiptsClient";

export default async function FinanceReceiptsPage() {
  const session = await requirePageSession(["finance.receipt.view"]);
  const [data, budget, accounts] = await Promise.all([
    listReceiptsQuery(),
    getBudgetVsActualQuery(),
    listAccountsWithBalancesQuery(),
  ]);

  const incomeLines = (budget?.lines ?? [])
    .filter((l) => l.type === "INCOME")
    .map((l) => ({ id: l.id, code: l.code, name: l.name }));

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="دفتر الإيصالات"
    >
      <FinanceSubNav />
      <ReceiptsClient
        items={data.items}
        runningTotal={data.runningTotal}
        incomeLines={incomeLines}
        accounts={accounts.map((a) => ({ id: a.id, name: a.name }))}
        currentUserId={session.user.id}
        currentUserName={session.user.fullName}
        canCreate={session.permissions.has("finance.receipt.create")}
        canPost={session.permissions.has("finance.receipt.post")}
        canReverse={session.permissions.has("finance.receipt.reverse")}
      />
    </AppLayout>
  );
}
