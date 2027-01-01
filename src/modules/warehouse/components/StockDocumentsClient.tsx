"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Play, Plus, Trash2, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { formatCairoDateTime } from "@/lib/dates";
import { formatEgp } from "@/lib/money";
import {
  approveStockDocumentAction,
  cancelStockDocumentAction,
  createStockDocumentAction,
  executeStockDocumentAction,
} from "@/modules/warehouse/actions/warehouse-actions";
import {
  STOCK_DOC_STATUS_META,
  STOCK_DOC_TYPE_LABELS,
} from "@/modules/warehouse/components/warehouse-meta";

interface StockDocItem {
  id: string;
  number: string;
  type: string;
  warehouseName: string;
  recipient: string | null;
  notes: string | null;
  status: string;
  statusReason: string | null;
  createdById: string | null;
  creatorName: string;
  createdAt: Date;
  version: number;
  lines: {
    id: string;
    itemCode: string;
    itemName: string;
    itemUnit: string;
    quantity: number;
    unitCost: string;
  }[];
}

export function StockDocumentsClient({
  docs,
  warehouses,
  items,
  currentUserId,
  canCreate,
  canApprove,
  canExecute,
}: {
  docs: StockDocItem[];
  warehouses: { id: string; name: string }[];
  items: { id: string; code: string; name: string; unit: string }[];
  currentUserId: string;
  canCreate: boolean;
  canApprove: boolean;
  canExecute: boolean;
}) {
  const router = useRouter();
  const [openCreate, setOpenCreate] = useState(false);
  const [type, setType] = useState<"IN" | "OUT" | "RETURN" | "ADJUST">("IN");
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? "");
  const [recipient, setRecipient] = useState("");
  const [notes, setNotes] = useState("");
  const [draftLines, setDraftLines] = useState<
    { itemId: string; quantity: string; unitCost: string }[]
  >([{ itemId: items[0]?.id ?? "", quantity: "1", unitCost: "0.00" }]);
  const [busy, setBusy] = useState(false);

  const [cancelTarget, setCancelTarget] = useState<StockDocItem | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await createStockDocumentAction({
      type,
      warehouseId,
      recipient: recipient || null,
      notes: notes || null,
      lines: draftLines.map((l) => ({
        itemId: l.itemId,
        quantity: Number(l.quantity),
        unitCost: l.unitCost || "0.00",
      })),
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`تم إنشاء المستند ${res.data.number}`);
    setOpenCreate(false);
    setRecipient("");
    setNotes("");
    router.refresh();
  }

  async function handleApprove(doc: StockDocItem) {
    setBusy(true);
    const res = await approveStockDocumentAction({ documentId: doc.id, version: doc.version });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم اعتماد المستند بنجاح");
    router.refresh();
  }

  async function handleExecute(doc: StockDocItem) {
    setBusy(true);
    const res = await executeStockDocumentAction({ documentId: doc.id, version: doc.version });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم تنفيذ المستند وتحديث أرصدة المخزن ذرّياً");
    router.refresh();
  }

  async function handleCancel(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelTarget) return;
    setBusy(true);
    const res = await cancelStockDocumentAction({
      documentId: cancelTarget.id,
      version: cancelTarget.version,
      reason: cancelReason,
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم إلغاء المستند");
    setCancelTarget(null);
    setCancelReason("");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {canCreate && (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => setOpenCreate(true)}>
            <Plus className="size-4" />
            مستند مخزني جديد
          </Button>
        </div>
      )}

      {docs.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-12 text-center text-sm">
            لا توجد مستندات مخزنية مسجلة بعد.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {docs.map((doc) => {
            const meta = STOCK_DOC_STATUS_META[doc.status];
            const isCreator = doc.createdById === currentUserId;
            return (
              <Card key={doc.id}>
                <CardHeader className="flex flex-wrap flex-row items-start justify-between gap-2 pb-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="font-mono text-sm" dir="ltr">
                        {doc.number}
                      </CardTitle>
                      <Badge variant="outline">{STOCK_DOC_TYPE_LABELS[doc.type]}</Badge>
                      <Badge variant={meta?.variant ?? "outline"}>{meta?.label ?? doc.status}</Badge>
                    </div>
                    <div className="text-muted-foreground mt-1 text-xs">
                      {doc.warehouseName} | المنشئ: {doc.creatorName} |{" "}
                      {formatCairoDateTime(doc.createdAt)}
                      {doc.recipient ? ` | المستلم: ${doc.recipient}` : ""}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {canApprove && doc.status === "DRAFT" && !isCreator && (
                      <Button size="sm" disabled={busy} onClick={() => handleApprove(doc)}>
                        <CheckCircle2 className="size-3.5" />
                        اعتماد المدير التنفيذي
                      </Button>
                    )}
                    {canExecute && doc.status === "APPROVED" && (
                      <Button size="sm" disabled={busy} onClick={() => handleExecute(doc)}>
                        <Play className="size-3.5" />
                        تنفيذ وتحديث الرصيد
                      </Button>
                    )}
                    {canCreate && (doc.status === "DRAFT" || doc.status === "APPROVED") && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setCancelTarget(doc)}
                      >
                        <XCircle className="size-3.5" />
                        إلغاء
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-1.5 text-xs">
                  {doc.lines.map((l) => (
                    <div key={l.id} className="flex items-center justify-between rounded border px-3 py-1.5">
                      <span>
                        <strong className="font-mono">{l.itemCode}</strong> — {l.itemName}
                      </span>
                      <span className="font-mono font-semibold">
                        الكمية: {l.quantity} {l.itemUnit}
                        {Number(l.unitCost) > 0 ? ` × ${formatEgp(l.unitCost)}` : ""}
                      </span>
                    </div>
                  ))}
                  {doc.notes && <p className="text-muted-foreground pt-1">ملاحظات: {doc.notes}</p>}
                  {doc.statusReason && (
                    <p className="text-destructive pt-1">سبب الإلغاء: {doc.statusReason}</p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Stock Document Dialog */}
      <Dialog open={openCreate} onOpenChange={setOpenCreate}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>إنشاء مستند مخزني (مسودة)</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1">
                <Label>نوع المستند *</Label>
                <Select value={type} onValueChange={(v) => setType((v as typeof type) ?? "IN")}>
                  <SelectTrigger>
                    <SelectValue>{STOCK_DOC_TYPE_LABELS[type]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(STOCK_DOC_TYPE_LABELS).map(([k, l]) => (
                      <SelectItem key={k} value={k}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1">
                <Label>المخزن *</Label>
                <Select value={warehouseId} onValueChange={(v) => setWarehouseId(v ?? "")}>
                  <SelectTrigger>
                    <SelectValue>
                      {warehouses.find((w) => w.id === warehouseId)?.name ?? "اختر المخزن"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {warehouses.map((w) => (
                      <SelectItem key={w.id} value={w.id}>
                        {w.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1">
                <Label htmlFor="sd-recip">المستلم / المورّد</Label>
                <Input
                  id="sd-recip"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="sd-notes">ملاحظات</Label>
                <Input id="sd-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            </div>

            <div className="space-y-2 rounded-lg border p-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold">الأصناف</Label>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() =>
                    setDraftLines((p) => [
                      ...p,
                      { itemId: items[0]?.id ?? "", quantity: "1", unitCost: "0.00" },
                    ])
                  }
                >
                  <Plus className="size-3" />
                  صنف آخر
                </Button>
              </div>
              {draftLines.map((line, idx) => (
                <div key={idx} className="grid items-end gap-2 sm:grid-cols-[1fr_90px_100px_36px]">
                  <Select
                    value={line.itemId}
                    onValueChange={(v) =>
                      setDraftLines((p) =>
                        p.map((r, i) => (i === idx ? { ...r, itemId: v ?? "" } : r)),
                      )
                    }
                  >
                    <SelectTrigger>
                      <SelectValue>
                        {items.find((it) => it.id === line.itemId)?.name ?? "اختر الصنف"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {items.map((it) => (
                        <SelectItem key={it.id} value={it.id}>
                          {it.code} — {it.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    type="number"
                    dir="ltr"
                    value={line.quantity}
                    onChange={(e) =>
                      setDraftLines((p) =>
                        p.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)),
                      )
                    }
                    placeholder="الكمية"
                    required
                  />
                  <Input
                    dir="ltr"
                    value={line.unitCost}
                    onChange={(e) =>
                      setDraftLines((p) =>
                        p.map((r, i) => (i === idx ? { ...r, unitCost: e.target.value } : r)),
                      )
                    }
                    placeholder="التكلفة"
                  />
                  {draftLines.length > 1 && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => setDraftLines((p) => p.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={busy}>
                حفظ كمسودة
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!cancelTarget} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>إلغاء المستند {cancelTarget?.number}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCancel} className="space-y-3">
            <div className="grid gap-1">
              <Label htmlFor="sd-cancel-reason">سبب الإلغاء (إلزامي)</Label>
              <Input
                id="sd-cancel-reason"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCancelTarget(null)}>
                إلغاء
              </Button>
              <Button type="submit" variant="destructive" disabled={busy}>
                تأكيد الإلغاء
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
