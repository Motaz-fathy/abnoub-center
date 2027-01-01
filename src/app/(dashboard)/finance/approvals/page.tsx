import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { FinanceSubNav } from "@/modules/finance/components/FinanceSubNav";
import { listApprovalsInboxQuery } from "@/modules/finance/queries/finance-queries";
import { ApprovalsInboxClient } from "@/modules/finance/components/ApprovalsInboxClient";

export default async function FinanceApprovalsPage() {
  const session = await requirePageSession(["finance.voucher.view", "finance.receipt.view"]);
  const inbox = await listApprovalsInboxQuery(session);

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="صندوق الاعتمادات المالية"
    >
      <FinanceSubNav />
      <ApprovalsInboxClient
        pendingReceipts={inbox.pendingReceipts}
        pendingVouchers={inbox.pendingVouchers}
        currentUserId={session.user.id}
      />
    </AppLayout>
  );
}
