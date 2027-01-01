import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { ReportsClient } from "@/modules/reports/components/ReportsClient";
import {
  getCorrespondenceReportQuery,
  getMembersReportQuery,
  getMonthlyFinanceReportQuery,
  getStockReportQuery,
  getTasksCompletionReportQuery,
} from "@/modules/reports/queries/reports-queries";

const REPORT_ENTRY_PERMISSIONS = [
  "finance.budget.view",
  "finance.receipt.view",
  "members.member.view",
  "warehouse.item.view",
  "archive.letter.view",
  "work.task.view",
];

export default async function ReportsPage() {
  const session = await requirePageSession(REPORT_ENTRY_PERMISSIONS);
  const perms = session.permissions;

  const canFinance =
    perms.has("finance.budget.view") || perms.has("finance.receipt.view");
  const canMembers = perms.has("members.member.view");
  const canStock = perms.has("warehouse.item.view");
  const canCorrespondence = perms.has("archive.letter.view");
  const canTasks = perms.has("work.task.view");

  const [
    financeReport,
    membersReport,
    stockReport,
    correspondenceReport,
    tasksReport,
  ] = await Promise.all([
    canFinance ? getMonthlyFinanceReportQuery() : Promise.resolve(null),
    canMembers ? getMembersReportQuery() : Promise.resolve(null),
    canStock ? getStockReportQuery() : Promise.resolve(null),
    canCorrespondence ? getCorrespondenceReportQuery() : Promise.resolve(null),
    canTasks ? getTasksCompletionReportQuery() : Promise.resolve(null),
  ]);

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="التقارير والتصدير"
    >
      <ReportsClient
        preparedBy={session.user.fullName}
        financeReport={financeReport}
        membersReport={membersReport}
        stockReport={stockReport}
        correspondenceReport={correspondenceReport}
        tasksReport={tasksReport}
      />
    </AppLayout>
  );
}
