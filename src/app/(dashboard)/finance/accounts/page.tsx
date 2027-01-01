import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { FinanceSubNav } from "@/modules/finance/components/FinanceSubNav";
import { getAccountLedgerQuery } from "@/modules/finance/queries/finance-queries";
import { AccountsClient } from "@/modules/finance/components/AccountsClient";

export default async function FinanceAccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ accountId?: string }>;
}) {
  const session = await requirePageSession([
    "finance.account.view",
    "finance.receipt.view",
    "finance.voucher.view",
  ]);
  const sp = await searchParams;
  const ledger = await getAccountLedgerQuery(sp.accountId);

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="الحسابات والخزينة"
    >
      <FinanceSubNav />
      <AccountsClient
        items={ledger.accounts}
        selectedAccount={ledger.selectedAccount}
        entries={ledger.entries}
        preparedBy={session.user.fullName}
        canManage={session.permissions.has("finance.receipt.post")}
      />
    </AppLayout>
  );
}
