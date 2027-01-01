import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageSession } from "@/lib/page-auth";
import { PRINT_HEADER_LINES } from "@/lib/brand";
import { formatEgp } from "@/lib/money";
import { PrintButton } from "@/modules/members/components/PrintButton";
import { Button } from "@/components/ui/button";
import { getReceiptForPrintQuery } from "@/modules/finance/queries/finance-queries";
import { METHOD_LABELS } from "@/modules/finance/components/finance-meta";

export default async function PrintReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePageSession(["finance.receipt.view"]);
  const { id } = await params;
  const rec = await getReceiptForPrintQuery(id);
  if (!rec) notFound();

  return (
    <div className="mx-auto max-w-2xl space-y-5 p-6 text-sm">
      <div className="no-print flex items-center justify-between border-b pb-3">
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<Link href="/finance/receipts" />}
        >
          رجوع لدفتر الإيصالات
        </Button>
        <PrintButton label="طباعة الإيصال" />
      </div>

      <div className="space-y-4 rounded-lg border-2 border-black p-5">
        <div className="border-b-2 border-black pb-3 text-center">
          <div className="text-xs font-bold">{PRINT_HEADER_LINES[0]}</div>
          <div className="text-xs">{PRINT_HEADER_LINES[1]}</div>
          <div className="text-sm font-bold">{PRINT_HEADER_LINES[2]}</div>
          <h1 className="mt-2 text-lg font-extrabold">إيصال استلام نقدية / متحصلات</h1>
          <div className="mt-1 flex justify-center gap-4 text-xs">
            <span>الرقم الإلكتروني: <strong dir="ltr">{rec.number}</strong></span>
            <span>الرقم الورقي المسلسل: <strong dir="ltr">{rec.paperSerialNo ?? "—"}</strong></span>
            <span>التاريخ: <strong>{rec.date}</strong></span>
          </div>
        </div>

        <div className="space-y-2 text-sm">
          <div>استلمنا من السيد / السيدة: <strong>{rec.payerName}</strong></div>
          {rec.memberNo && (
            <div>رقم العضوية: <strong dir="ltr">{rec.memberNo}</strong></div>
          )}
          <div>
            مبلغاً وقدره: <strong className="font-mono">{formatEgp(rec.amount)}</strong>
          </div>
          <div className="rounded border border-black bg-neutral-50 p-2 font-semibold">
            {rec.amountInWords}
          </div>
          <div>وذلك عن: <strong>{rec.purpose}</strong></div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>بند الميزانية: <strong>{rec.budgetLineName}</strong></div>
            <div>طريقة السداد: <strong>{METHOD_LABELS[rec.method] ?? rec.method}</strong></div>
            <div>الحساب: <strong>{rec.accountName}</strong></div>
            <div>المستلم: <strong>{rec.receiverName}</strong></div>
          </div>
        </div>

        {/* Paper book running figures (§14.3) */}
        <table className="w-full border-collapse border border-black text-center text-xs">
          <thead>
            <tr className="bg-neutral-100">
              <th className="border border-black p-1.5">ما قبله</th>
              <th className="border border-black p-1.5">المحصل</th>
              <th className="border border-black p-1.5">الإجمالي</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-black p-1.5 font-mono">{formatEgp(rec.previousTotal)}</td>
              <td className="border border-black p-1.5 font-mono font-bold">{formatEgp(rec.amount)}</td>
              <td className="border border-black p-1.5 font-mono font-bold">{formatEgp(rec.runningTotal)}</td>
            </tr>
          </tbody>
        </table>

        <div className="grid grid-cols-2 gap-4 pt-6 text-center text-xs font-semibold">
          <div>توقيع المستلم: ........................</div>
          <div>اعتماد أمين الصندوق: ........................</div>
        </div>
      </div>
    </div>
  );
}
