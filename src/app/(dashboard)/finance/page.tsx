import Decimal from "decimal.js";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Landmark, Scale, Wallet } from "lucide-react";
import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { StatCard } from "@/components/shared/StatCard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatEgp } from "@/lib/money";
import { FinanceSubNav } from "@/modules/finance/components/FinanceSubNav";
import {
  getBudgetVsActualQuery,
  listAccountsWithBalancesQuery,
  listApprovalsInboxQuery,
} from "@/modules/finance/queries/finance-queries";

export default async function FinanceOverviewPage() {
  const session = await requirePageSession([
    "finance.receipt.view",
    "finance.voucher.view",
    "finance.budget.view",
  ]);

  const [accountsData, budgetData, inbox] = await Promise.all([
    listAccountsWithBalancesQuery(),
    getBudgetVsActualQuery(),
    listApprovalsInboxQuery(session),
  ]);

  let totalBalance = new Decimal(0);
  for (const a of accountsData) totalBalance = totalBalance.plus(new Decimal(a.currentBalance));

  let totalActualIncome = new Decimal(0);
  let totalActualExpense = new Decimal(0);
  for (const l of budgetData?.lines ?? []) {
    if (l.type === "INCOME") totalActualIncome = totalActualIncome.plus(new Decimal(l.actualAmount));
    else totalActualExpense = totalActualExpense.plus(new Decimal(l.actualAmount));
  }

  const pendingApprovals = inbox.pendingReceipts.length + inbox.pendingVouchers.length;

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="الإدارة المالية"
    >
      <FinanceSubNav />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Wallet}
          label="إجمالي الأرصدة المتاحة"
          value={formatEgp(totalBalance)}
          hint={`${accountsData.length} حسابات نشطة`}
        />
        <StatCard
          icon={ArrowDownLeft}
          label="إيرادات السنة المرحّلة"
          value={formatEgp(totalActualIncome)}
          tone="green"
        />
        <StatCard
          icon={ArrowUpRight}
          label="مصروفات السنة المدفوعة"
          value={formatEgp(totalActualExpense)}
          tone="red"
        />
        <StatCard
          icon={Scale}
          label="مستندات بانتظار قرارك"
          value={pendingApprovals}
          tone="amber"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">أرصدة الخزينة والبنوك</CardTitle>
              <CardDescription>محسوبة لحظياً من الإيصالات المرحّلة وأذون الصرف المدفوعة</CardDescription>
            </div>
            <Button
              size="sm"
              variant="outline"
              nativeButton={false}
              render={<Link href="/finance/accounts" />}
            >
              التفاصيل
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {accountsData.map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded-lg border p-3">
                <div className="flex items-center gap-2">
                  <Landmark className="text-primary size-4" />
                  <div>
                    <div className="text-sm font-semibold">{a.name}</div>
                    <div className="text-muted-foreground text-xs">
                      {a.type === "CASH" ? "خزينة نقدية" : "حساب بنكي"}
                    </div>
                  </div>
                </div>
                <span className="font-mono text-sm font-bold">{formatEgp(a.currentBalance)}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              السنة المالية {budgetData?.fiscalYear.name ?? "—"}
            </CardTitle>
            <CardDescription>
              الإجراءات السريعة المتاحة حسب دورك المالي
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2">
            <Button variant="outline" nativeButton={false} render={<Link href="/finance/receipts" />}>
              دفتر الإيصالات
            </Button>
            <Button variant="outline" nativeButton={false} render={<Link href="/finance/vouchers" />}>
              أذون الصرف
            </Button>
            <Button variant="outline" nativeButton={false} render={<Link href="/finance/budget" />}>
              الميزانية مقابل الفعلي
            </Button>
            <Button variant="outline" nativeButton={false} render={<Link href="/finance/activities" />}>
              خطط الأنشطة السنوية
            </Button>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
