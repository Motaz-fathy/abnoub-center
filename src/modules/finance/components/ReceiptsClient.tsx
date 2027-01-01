"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { CheckCircle2, Plus, Printer, RotateCcw, XCircle } from "lucide-react";
import { DataTable } from "@/components/shared/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatEgp } from "@/lib/money";
import {
  cancelReceiptAction,
  createReceiptAction,
  postReceiptAction,
  reverseReceiptAction,
} from "@/modules/finance/actions/finance-actions";
import { METHOD_LABELS, RECEIPT_STATUS_META } from "@/modules/finance/components/finance-meta";

export interface ReceiptItem {
  id: string;
  number: string;
  paperSerialNo: string | null;
  date: string;
  payerName: string;
  amount: string;
  purpose: string;
  budgetLineName: string;
  accountName: string;
  method: string;
  status: string;
  previousTotal: string;
  runningTotal: string;
  createdById: string | null;
  version: number;
}

export function ReceiptsClient({
  items,
  runningTotal,
  incomeLines,
  accounts,
  currentUserId,
  currentUserName,
  canCreate,
  canPost,
  canReverse,
}: {
  items: ReceiptItem[];
  runningTotal: string;
  incomeLines: { id: string; code: string; name: string }[];
  accounts: { id: string; name: string }[];
  currentUserId: string;
  currentUserName: string;
  canCreate: boolean;
  canPost: boolean;
  canReverse: boolean;
}) {
  const router = useRouter();
  const todayStr = useMemo(
    () =>
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Cairo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date()),
    [],
  );

  const [openCreate, setOpenCreate] = useState(false);
  const [date, setDate] = useState(todayStr);
  const [payerName, setPayerName] = useState("");
  const [amount, setAmount] = useState("");
  const [purpose, setPurpose] = useState("");
  const [paperSerialNo, setPaperSerialNo] = useState("");
  const [budgetLineId, setBudgetLineId] = useState(incomeLines[0]?.id ?? "");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [method, setMethod] = useState<"CASH" | "BANK_TRANSFER" | "CHECK">("CASH");
  const [busy, setBusy] = useState(false);

  const [reasonTarget, setReasonTarget] = useState<{
    mode: "reverse" | "cancel";
    item: ReceiptItem;
  } | null>(null);
  const [reason, setReason] = useState("");

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await createReceiptAction({
      date,
      payerName,
      amount,
      purpose,
      paperSerialNo,
      budgetLineId,
      accountId,
      method,
      receiverName: currentUserName,
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`تم إنشاء مسودة الإيصال ${res.data.number}`);
    setOpenCreate(false);
    setPayerName("");
    setAmount("");
    setPurpose("");
    setPaperSerialNo("");
    router.refresh();
  }

  async function handlePost(item: ReceiptItem) {
    const res = await postReceiptAction({ receiptId: item.id, version: item.version });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم ترحيل الإيصال بنجاح");
    router.refresh();
  }

  async function handleReasonSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reasonTarget) return;
    setBusy(true);
    const res =
      reasonTarget.mode === "reverse"
        ? await reverseReceiptAction({
            receiptId: reasonTarget.item.id,
            version: reasonTarget.item.version,
            reason,
          })
        : await cancelReceiptAction({
            receiptId: reasonTarget.item.id,
            version: reasonTarget.item.version,
            reason,
          });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(
      reasonTarget.mode === "reverse" ? "تم إنشاء القيد العكسي بنجاح" : "تم إلغاء الإيصال",
    );
    setReasonTarget(null);
    setReason("");
    router.refresh();
  }

  const columns: ColumnDef<ReceiptItem>[] = [
    {
      accessorKey: "number",
      header: "الرقم / الدفتر الورقي",
      cell: ({ row }) => (
        <div>
          <div className="font-mono text-xs font-semibold" dir="ltr">
            {row.original.number}
          </div>
          {row.original.paperSerialNo && (
            <div className="text-muted-foreground text-[11px]">
              ورقي: {row.original.paperSerialNo}
            </div>
          )}
        </div>
      ),
    },
    {
      accessorKey: "payerName",
      header: "الدافع والبيان",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.payerName}</div>
          <div className="text-muted-foreground text-xs">{row.original.purpose}</div>
        </div>
      ),
    },
    {
      accessorKey: "budgetLineName",
      header: "بند الإيراد / الحساب",
      cell: ({ row }) => (
        <div className="text-xs">
          <div>{row.original.budgetLineName}</div>
          <div className="text-muted-foreground">{row.original.accountName}</div>
        </div>
      ),
    },
    {
      accessorKey: "amount",
      header: "المحصل / التراكمي",
      cell: ({ row }) => (
        <div className="text-xs">
          <div className="font-mono font-bold">{formatEgp(row.original.amount)}</div>
          <div className="text-muted-foreground">
            ما قبله: {formatEgp(row.original.previousTotal)} | الإجمالي:{" "}
            {formatEgp(row.original.runningTotal)}
          </div>
        </div>
      ),
    },
    {
      accessorKey: "status",
      header: "الحالة",
      cell: ({ row }) => {
        const meta = RECEIPT_STATUS_META[row.original.status] ?? {
          label: row.original.status,
          variant: "outline" as const,
        };
        return <Badge variant={meta.variant}>{meta.label}</Badge>;
      },
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => {
        const item = row.original;
        const isCreator = item.createdById === currentUserId;
        return (
          <div className="flex flex-wrap items-center justify-end gap-1">
            {canPost && item.status === "DRAFT" && !isCreator && (
              <Button size="sm" onClick={() => handlePost(item)}>
                <CheckCircle2 className="size-3.5" />
                ترحيل
              </Button>
            )}
            {canReverse && item.status === "POSTED" && Number(item.amount) > 0 && (
              <Button
                size="sm"
                variant="destructive"
                onClick={() => setReasonTarget({ mode: "reverse", item })}
              >
                <RotateCcw className="size-3.5" />
                عكس
              </Button>
            )}
            {canCreate && item.status === "DRAFT" && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setReasonTarget({ mode: "cancel", item })}
              >
                <XCircle className="size-3.5" />
                إلغاء
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              nativeButton={false}
              render={<Link href={`/finance/receipts/${item.id}/print`} />}
            >
              <Printer className="size-4" />
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
        <span>
          إجمالي المتحصلات المرحّلة بالدفتر: <strong className="font-mono">{formatEgp(runningTotal)}</strong>
        </span>
        {canCreate && (
          <Button size="sm" onClick={() => setOpenCreate(true)}>
            <Plus className="size-4" />
            إيصال جديد
          </Button>
        )}
      </div>

      <DataTable columns={columns} data={items} emptyTitle="لا توجد إيصالات مسجلة في السنة الحالية" />

      <Dialog open={openCreate} onOpenChange={setOpenCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تسجيل إيصال تحصيل جديد (مسودة)</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1">
              <Label htmlFor="rec-date">التاريخ *</Label>
              <Input id="rec-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="rec-serial">رقم الإيصال الورقي *</Label>
              <Input
                id="rec-serial"
                dir="ltr"
                value={paperSerialNo}
                onChange={(e) => setPaperSerialNo(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-1 sm:col-span-2">
              <Label htmlFor="rec-payer">اسم الدافع *</Label>
              <Input id="rec-payer" value={payerName} onChange={(e) => setPayerName(e.target.value)} required />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="rec-amount">المبلغ (ج.م) *</Label>
              <Input
                id="rec-amount"
                dir="ltr"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="150.00"
                required
              />
            </div>
            <div className="grid gap-1">
              <Label>طريقة السداد</Label>
              <Select value={method} onValueChange={(v) => setMethod((v as typeof method) ?? "CASH")}>
                <SelectTrigger>
                  <SelectValue>{METHOD_LABELS[method]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(METHOD_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1 sm:col-span-2">
              <Label>بند الإيراد *</Label>
              <Select value={budgetLineId} onValueChange={(v) => setBudgetLineId(v ?? "")}>
                <SelectTrigger>
                  <SelectValue>
                    {incomeLines.find((l) => l.id === budgetLineId)?.name ?? "اختر بند الإيراد"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {incomeLines.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.code} — {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1 sm:col-span-2">
              <Label>الحساب / الخزينة *</Label>
              <Select value={accountId} onValueChange={(v) => setAccountId(v ?? "")}>
                <SelectTrigger>
                  <SelectValue>
                    {accounts.find((a) => a.id === accountId)?.name ?? "اختر الحساب"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1 sm:col-span-2">
              <Label htmlFor="rec-purpose">البيان / الغرض *</Label>
              <Input id="rec-purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)} required />
            </div>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "جاري الحفظ..." : "حفظ كمسودة"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!reasonTarget} onOpenChange={(o) => !o && setReasonTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {reasonTarget?.mode === "reverse" ? "قيد عكسي لإيصال مرحّل" : "إلغاء مسودة إيصال"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleReasonSubmit} className="space-y-4">
            <div className="grid gap-1.5">
              <Label htmlFor="rec-reason">السبب (إلزامي للتدقيق)</Label>
              <Input
                id="rec-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReasonTarget(null)}>
                إلغاء
              </Button>
              <Button type="submit" variant="destructive" disabled={busy}>
                تأكيد
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
