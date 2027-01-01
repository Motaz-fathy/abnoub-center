import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageSession } from "@/lib/page-auth";
import { PRINT_HEADER_LINES } from "@/lib/brand";
import { formatEgp } from "@/lib/money";
import { PrintButton } from "@/modules/members/components/PrintButton";
import { Button } from "@/components/ui/button";
import { getVoucherForPrintQuery } from "@/modules/finance/queries/finance-queries";
import { METHOD_LABELS } from "@/modules/finance/components/finance-meta";

export default async function PrintVoucherPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePageSession(["finance.voucher.view"]);
  const { id } = await params;
  const v = await getVoucherForPrintQuery(id);
  if (!v) notFound();

  return (
    <div className="mx-auto max-w-2xl space-y-5 p-6 text-sm">
      <div className="no-print flex items-center justify-between border-b pb-3">
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<Link href="/finance/vouchers" />}
        >
          رجوع لأذون الصرف
        </Button>
        <PrintButton label="طباعة إذن الصرف" />
      </div>

      <div className="space-y-4 rounded-lg border-2 border-black p-5">
        <div className="border-b-2 border-black pb-3 text-center">
          <div className="text-xs font-bold">{PRINT_HEADER_LINES[0]}</div>
          <div className="text-xs">{PRINT_HEADER_LINES[1]}</div>
          <div className="text-sm font-bold">{PRINT_HEADER_LINES[2]}</div>
          <h1 className="mt-2 text-lg font-extrabold">إذن صرف مالي (توقيع مزدوج)</h1>
          <div className="mt-1 flex justify-center gap-4 text-xs">
            <span>رقم الإذن: <strong dir="ltr">{v.number}</strong></span>
            <span>التاريخ: <strong>{v.date}</strong></span>
          </div>
        </div>

        <div className="space-y-2 text-sm">
          <div>يُصرف للسيد / الجهة: <strong>{v.payee}</strong></div>
          <div>مبلغاً وقدره: <strong className="font-mono">{formatEgp(v.amount)}</strong></div>
          <div className="rounded border border-black bg-neutral-50 p-2 font-semibold">
            {v.amountInWords}
          </div>
          <div>وذلك مقابل: <strong>{v.description}</strong></div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>بند الميزانية: <strong>{v.budgetLineName}</strong></div>
            <div>الحساب: <strong>{v.accountName}</strong></div>
            <div>الطريقة: <strong>{METHOD_LABELS[v.method] ?? v.method}</strong></div>
            {v.activityName && <div>النشاط: <strong>{v.activityName}</strong></div>}
          </div>
        </div>

        {/* Dual Signatory Block */}
        <div className="grid grid-cols-3 gap-4 border-t border-black pt-6 text-center text-xs font-semibold">
          <div>
            <div>المدير التنفيذي</div>
            <div className="mt-6">.....................</div>
          </div>
          <div>
            <div>أمين الصندوق (توقيع أول)</div>
            <div className="mt-6">.....................</div>
          </div>
          <div>
            <div>رئيس مجلس الإدارة (توقيع ثانٍ)</div>
            <div className="mt-6">.....................</div>
          </div>
        </div>
      </div>
    </div>
  );
}
