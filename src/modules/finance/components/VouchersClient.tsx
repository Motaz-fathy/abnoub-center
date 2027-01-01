"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { Plus, Printer, RotateCcw, Send, XCircle } from "lucide-react";
import { DataTable } from "@/components/shared/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  cancelVoucherAction,
  createVoucherAction,
  reverseVoucherAction,
  submitVoucherAction,
} from "@/modules/finance/actions/finance-actions";
import { METHOD_LABELS, VOUCHER_STATUS_META } from "@/modules/finance/components/finance-meta";

export interface VoucherItem {
  id: string;
  number: string;
  date: string;
  payee: string;
  amount: string;
  description: string;
  budgetLineName: string;
  accountName: string;
  activityName: string | null;
  status: string;
  statusReason: string | null;
  overrunApproved: boolean;
  version: number;
}

export function VouchersClient({
  items,
  expenseLines,
  accounts,
  activities,
  canCreate,
  canReverse,
}: {
  items: VoucherItem[];
  expenseLines: { id: string; code: string; name: string }[];
  accounts: { id: string; name: string }[];
  activities: { id: string; name: string; budgetLineId: string }[];
  canCreate: boolean;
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
  const [payee, setPayee] = useState("");
  const [amount, setAmount] = useState("");
  const [budgetLineId, setBudgetLineId] = useState(expenseLines[0]?.id ?? "");
  const [activityId, setActivityId] = useState("");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [method, setMethod] = useState<"CASH" | "BANK_TRANSFER" | "CHECK">("CASH");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  const [reasonTarget, setReasonTarget] = useState<{
    mode: "cancel" | "reverse";
    item: VoucherItem;
  } | null>(null);
  const [reason, setReason] = useState("");

  const matchingActivities = activities.filter((a) => a.budgetLineId === budgetLineId);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await createVoucherAction({
      date,
      payee,
      amount,
      budgetLineId,
      activityId: activityId || null,
      accountId,
      method,
      description,
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`تم إنشاء مسودة إذن الصرف ${res.data.number}`);
    setOpenCreate(false);
    setPayee("");
    setAmount("");
    setDescription("");
    setActivityId("");
    router.refresh();
  }

  async function handleSubmitVoucher(item: VoucherItem) {
    const res = await submitVoucherAction({ voucherId: item.id, version: item.version });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم إرسال إذن الصرف للمراجعة");
    router.refresh();
  }

  async function handleReasonSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reasonTarget) return;
    setBusy(true);
    const res =
      reasonTarget.mode === "reverse"
        ? await reverseVoucherAction({
            voucherId: reasonTarget.item.id,
            version: reasonTarget.item.version,
            reason,
          })
        : await cancelVoucherAction({
            voucherId: reasonTarget.item.id,
            version: reasonTarget.item.version,
            reason,
          });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(
      reasonTarget.mode === "reverse" ? "تم إنشاء القيد العكسي بنجاح" : "تم إلغاء إذن الصرف",
    );
    setReasonTarget(null);
    setReason("");
    router.refresh();
  }

  const columns: ColumnDef<VoucherItem>[] = [
    {
      accessorKey: "number",
      header: "الرقم / التاريخ",
      cell: ({ row }) => (
        <div>
          <div className="font-mono text-xs font-semibold" dir="ltr">
            {row.original.number}
          </div>
          <div className="text-muted-foreground text-[11px]">{row.original.date}</div>
        </div>
      ),
    },
    {
      accessorKey: "payee",
      header: "المستفيد والبيان",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.payee}</div>
          <div className="text-muted-foreground text-xs">{row.original.description}</div>
          {row.original.statusReason && (
            <div className="text-destructive text-[11px]">ملاحظة: {row.original.statusReason}</div>
          )}
        </div>
      ),
    },
    {
      accessorKey: "budgetLineName",
      header: "بند الميزانية / النشاط",
      cell: ({ row }) => (
        <div className="text-xs">
          <div>{row.original.budgetLineName}</div>
          {row.original.activityName && (
            <div className="text-muted-foreground">نشاط: {row.original.activityName}</div>
          )}
        </div>
      ),
    },
    {
      accessorKey: "amount",
      header: "المبلغ",
      cell: ({ row }) => (
        <div className="font-mono text-xs font-bold">{formatEgp(row.original.amount)}</div>
      ),
    },
    {
      accessorKey: "status",
      header: "الحالة",
      cell: ({ row }) => {
        const meta = VOUCHER_STATUS_META[row.original.status] ?? {
          label: row.original.status,
          variant: "outline" as const,
        };
        return (
          <div className="flex flex-wrap gap-1">
            <Badge variant={meta.variant}>{meta.label}</Badge>
            {row.original.overrunApproved && (
              <Badge variant="outline">تجاوز معتمد</Badge>
            )}
          </div>
        );
      },
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className="flex flex-wrap items-center justify-end gap-1">
            {canCreate && item.status === "DRAFT" && (
              <Button size="sm" onClick={() => handleSubmitVoucher(item)}>
                <Send className="size-3.5" />
                تقديم
              </Button>
            )}
            {canCreate &&
              item.status !== "PAID" &&
              item.status !== "REVERSED" &&
              item.status !== "CANCELLED" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setReasonTarget({ mode: "cancel", item })}
                >
                  <XCircle className="size-3.5" />
                  إلغاء
                </Button>
              )}
            {canReverse && item.status === "PAID" && Number(item.amount) > 0 && (
              <Button
                size="sm"
                variant="destructive"
                onClick={() => setReasonTarget({ mode: "reverse", item })}
              >
                <RotateCcw className="size-3.5" />
                عكس
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              nativeButton={false}
              render={<Link href={`/finance/vouchers/${item.id}/print`} />}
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
      {canCreate && (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => setOpenCreate(true)}>
            <Plus className="size-4" />
            إذن صرف جديد
          </Button>
        </div>
      )}

      <DataTable columns={columns} data={items} emptyTitle="لا توجد أذون صرف في السنة الحالية" />

      <Dialog open={openCreate} onOpenChange={setOpenCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>إنشاء إذن صرف جديد (مسودة)</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1">
              <Label htmlFor="v-date">التاريخ *</Label>
              <Input id="v-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="v-amount">المبلغ (ج.م) *</Label>
              <Input
                id="v-amount"
                dir="ltr"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-1 sm:col-span-2">
              <Label htmlFor="v-payee">اسم المستفيد *</Label>
              <Input id="v-payee" value={payee} onChange={(e) => setPayee(e.target.value)} required />
            </div>
            <div className="grid gap-1 sm:col-span-2">
              <Label>بند الميزانية *</Label>
              <Select
                value={budgetLineId}
                onValueChange={(v) => {
                  setBudgetLineId(v ?? "");
                  setActivityId("");
                }}
              >
                <SelectTrigger>
                  <SelectValue>
                    {expenseLines.find((l) => l.id === budgetLineId)?.name ?? "اختر البند"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {expenseLines.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.code} — {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {matchingActivities.length > 0 && (
              <div className="grid gap-1 sm:col-span-2">
                <Label>النشاط المرتبط (اختياري)</Label>
                <Select
                  value={activityId || "NONE"}
                  onValueChange={(v) => setActivityId(v === "NONE" ? "" : (v ?? ""))}
                >
                  <SelectTrigger>
                    <SelectValue>
                      {matchingActivities.find((a) => a.id === activityId)?.name ?? "بدون ربط بنشاط"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">بدون ربط بنشاط</SelectItem>
                    {matchingActivities.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="grid gap-1">
              <Label>حساب الصرف *</Label>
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
            <div className="grid gap-1">
              <Label>طريقة الصرف</Label>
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
              <Label htmlFor="v-desc">بيان الصرف *</Label>
              <Textarea
                id="v-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
              />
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
              {reasonTarget?.mode === "reverse" ? "قيد عكسي لإذن صرف مدفوع" : "إلغاء إذن صرف"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleReasonSubmit} className="space-y-4">
            <div className="grid gap-1.5">
              <Label htmlFor="v-reason">السبب (إلزامي للتدقيق)</Label>
              <Input
                id="v-reason"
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
