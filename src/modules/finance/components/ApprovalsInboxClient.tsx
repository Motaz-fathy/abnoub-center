"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, CreditCard, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatEgp } from "@/lib/money";
import {
  approveVoucherChairmanAction,
  payVoucherAction,
  postReceiptAction,
  returnVoucherAction,
  reviewVoucherDirectorAction,
  reviewVoucherTreasurerAction,
} from "@/modules/finance/actions/finance-actions";
import { VOUCHER_STATUS_META } from "@/modules/finance/components/finance-meta";

interface PendingReceipt {
  id: string;
  number: string;
  paperSerialNo: string | null;
  date: string;
  payerName: string;
  amount: string;
  purpose: string;
  memberId: string | null;
  createdById: string | null;
  version: number;
}

interface PendingVoucher {
  id: string;
  number: string;
  date: string;
  payee: string;
  amount: string;
  description: string;
  status: string;
  createdById: string | null;
  version: number;
  budgetLineName: string;
}

export function ApprovalsInboxClient({
  pendingReceipts,
  pendingVouchers,
  currentUserId,
}: {
  pendingReceipts: PendingReceipt[];
  pendingVouchers: PendingVoucher[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [returnTarget, setReturnTarget] = useState<PendingVoucher | null>(null);
  const [returnReason, setReturnReason] = useState("");
  const [overrunTarget, setOverrunTarget] = useState<PendingVoucher | null>(null);
  const [overrunChecked, setOverrunChecked] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handlePostReceipt(rec: PendingReceipt) {
    setBusy(true);
    const res = await postReceiptAction({
      receiptId: rec.id,
      version: rec.version,
      activateLinkedMember: Boolean(rec.memberId),
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`تم ترحيل الإيصال ${rec.number}`);
    router.refresh();
  }

  async function handleAdvanceVoucher(v: PendingVoucher, overrunApproved = false) {
    setBusy(true);
    let res: { ok: boolean; error?: string } = { ok: false, error: "خطوة غير معروفة" };
    if (v.status === "SUBMITTED") {
      res = await reviewVoucherTreasurerAction({ voucherId: v.id, version: v.version });
    } else if (v.status === "TREASURER_REVIEWED") {
      res = await reviewVoucherDirectorAction({ voucherId: v.id, version: v.version });
    } else if (v.status === "DIRECTOR_REVIEWED") {
      res = await approveVoucherChairmanAction({
        voucherId: v.id,
        version: v.version,
        overrunApproved,
      });
    } else if (v.status === "APPROVED") {
      res = await payVoucherAction({ voucherId: v.id, version: v.version });
    }
    setBusy(false);

    if (!res.ok) {
      if (v.status === "DIRECTOR_REVIEWED" && res.error?.includes("تجاوز الميزانية")) {
        setOverrunTarget(v);
        setOverrunChecked(false);
      }
      toast.error(res.error ?? "تعذر تنفيذ الإجراء");
      return;
    }

    toast.success(`تم تحديث إذن الصرف ${v.number} بنجاح`);
    setOverrunTarget(null);
    router.refresh();
  }

  async function handleReturnSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!returnTarget) return;
    setBusy(true);
    const res = await returnVoucherAction({
      voucherId: returnTarget.id,
      version: returnTarget.version,
      reason: returnReason,
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم إرجاع إذن الصرف للمُعد مع الملاحظة");
    setReturnTarget(null);
    setReturnReason("");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            إيصالات بانتظار الترحيل ({pendingReceipts.length})
          </CardTitle>
          <CardDescription>
            يُحظر على منشئ الإيصال ترحيله بنفسه
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {pendingReceipts.length === 0 ? (
            <p className="text-muted-foreground text-sm">لا توجد إيصالات معلقة للترحيل.</p>
          ) : (
            pendingReceipts.map((r) => {
              const isCreator = r.createdById === currentUserId;
              return (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                >
                  <div>
                    <div className="font-semibold">
                      <span className="font-mono" dir="ltr">
                        {r.number}
                      </span>{" "}
                      — {r.payerName}
                    </div>
                    <div className="text-muted-foreground text-xs">
                      {r.purpose} | ورقي: {r.paperSerialNo ?? "—"} | {r.date}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold">{formatEgp(r.amount)}</span>
                    <Button
                      size="sm"
                      disabled={busy || isCreator}
                      onClick={() => handlePostReceipt(r)}
                    >
                      <CheckCircle2 className="size-4" />
                      {isCreator ? "أنشأته أنت" : "ترحيل"}
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            أذون صرف بانتظار المراجعة / الاعتماد / الصرف ({pendingVouchers.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {pendingVouchers.length === 0 ? (
            <p className="text-muted-foreground text-sm">لا توجد أذون صرف بانتظار قرارك حالياً.</p>
          ) : (
            pendingVouchers.map((v) => {
              const isCreator = v.createdById === currentUserId && v.status !== "APPROVED";
              const meta = VOUCHER_STATUS_META[v.status];
              return (
                <div
                  key={v.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 font-semibold">
                      <span className="font-mono" dir="ltr">
                        {v.number}
                      </span>
                      <span>{v.payee}</span>
                      <Badge variant={meta?.variant ?? "outline"}>{meta?.label ?? v.status}</Badge>
                    </div>
                    <div className="text-muted-foreground text-xs">
                      {v.budgetLineName} — {v.description}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold">{formatEgp(v.amount)}</span>
                    {v.status !== "APPROVED" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => setReturnTarget(v)}
                      >
                        <Undo2 className="size-3.5" />
                        إرجاع
                      </Button>
                    )}
                    <Button
                      size="sm"
                      disabled={busy || isCreator}
                      onClick={() => handleAdvanceVoucher(v)}
                    >
                      {v.status === "APPROVED" ? (
                        <>
                          <CreditCard className="size-4" />
                          تسجيل الصرف
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="size-4" />
                          {isCreator ? "أنشأته أنت" : "موافقة"}
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Dialog open={!!returnTarget} onOpenChange={(o) => !o && setReturnTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>إرجاع إذن الصرف {returnTarget?.number}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleReturnSubmit} className="space-y-4">
            <div className="grid gap-1.5">
              <Label htmlFor="ret-reason">ملاحظة الإرجاع (إلزامية)</Label>
              <Input
                id="ret-reason"
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReturnTarget(null)}>
                إلغاء
              </Button>
              <Button type="submit" variant="destructive" disabled={busy}>
                إرجاع للمُعد
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!overrunTarget} onOpenChange={(o) => !o && setOverrunTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تأكيد اعتماد تجاوز بند الميزانية</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <p>
              إذن الصرف <strong>{overrunTarget?.number}</strong> يتجاوز المبلغ المخطط لبند{" "}
              <strong>{overrunTarget?.budgetLineName}</strong>.
            </p>
            <label className="flex items-center gap-2">
              <Checkbox
                checked={overrunChecked}
                onCheckedChange={(v) => setOverrunChecked(Boolean(v))}
              />
              <span>أوافق بصفتي رئيس مجلس الإدارة على تجاوز هذا البند</span>
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOverrunTarget(null)}>
              إلغاء
            </Button>
            <Button
              disabled={!overrunChecked || busy}
              onClick={() => overrunTarget && handleAdvanceVoucher(overrunTarget, true)}
            >
              اعتماد التجاوز
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
