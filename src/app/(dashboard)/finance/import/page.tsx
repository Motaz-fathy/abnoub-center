import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { FinanceSubNav } from "@/modules/finance/components/FinanceSubNav";
import { listAccountsWithBalancesQuery } from "@/modules/finance/queries/finance-queries";
import { ExcelImportClient } from "@/modules/finance/components/ExcelImportClient";

export default async function FinanceImportPage() {
  const session = await requirePageSession([
    "finance.receipt.create",
    "finance.voucher.create",
    "finance.receipt.post",
    "finance.year.close",
  ]);
  const accounts = await listAccountsWithBalancesQuery();

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="استيراد البيانات من Excel"
    >
      <FinanceSubNav />
      <ExcelImportClient accounts={accounts.map((a) => ({ id: a.id, name: a.name }))} />
    </AppLayout>
  );
}
