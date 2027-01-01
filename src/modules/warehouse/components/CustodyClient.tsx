"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { type ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { Plus, RotateCcw } from "lucide-react";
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
import { formatCairoDateTime } from "@/lib/dates";
import {
  issueCustodyAction,
  returnCustodyAction,
} from "@/modules/warehouse/actions/warehouse-actions";

interface CustodyItem {
  id: string;
  itemCode: string;
  itemName: string;
  itemUnit: string;
  warehouseName: string;
  holderName: string;
  quantity: number;
  issuedAt: Date;
  returnedAt: Date | null;
  returnCondition: string | null;
}

export function CustodyClient({
  items,
  warehouses,
  assetItems,
  users,
  canManage,
}: {
  items: CustodyItem[];
  warehouses: { id: string; name: string }[];
  assetItems: { id: string; code: string; name: string; quantity: number }[];
  users: { id: string; fullName: string }[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [openIssue, setOpenIssue] = useState(false);
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? "");
  const [itemId, setItemId] = useState(assetItems[0]?.id ?? "");
  const [holderId, setHolderId] = useState(users[0]?.id ?? "");
  const [quantity, setQuantity] = useState("1");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const [returnTarget, setReturnTarget] = useState<CustodyItem | null>(null);
  const [returnCondition, setReturnCondition] = useState("سليمة");

  async function handleIssue(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await issueCustodyAction({
      warehouseId,
      itemId,
      holderId,
      quantity: Number(quantity) || 1,
      notes: notes || null,
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم تسليم العهدة وخصمها من رصيد المخزن");
    setOpenIssue(false);
    setNotes("");
    router.refresh();
  }

  async function handleReturn(e: React.FormEvent) {
    e.preventDefault();
    if (!returnTarget) return;
    setBusy(true);
    const res = await returnCustodyAction({
      custodyId: returnTarget.id,
      returnCondition,
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم استرداد العهدة وإعادتها لرصيد المخزن");
    setReturnTarget(null);
    router.refresh();
  }

  const columns: ColumnDef<CustodyItem>[] = [
    {
      accessorKey: "itemName",
      header: "الصنف / الأصل",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.itemName}</div>
          <div className="text-muted-foreground font-mono text-xs" dir="ltr">
            {row.original.itemCode}
          </div>
        </div>
      ),
    },
    { accessorKey: "holderName", header: "حامل العهدة" },
    {
      accessorKey: "quantity",
      header: "الكمية",
      cell: ({ row }) => `${row.original.quantity} ${row.original.itemUnit}`,
    },
    {
      accessorKey: "issuedAt",
      header: "تاريخ التسليم",
      cell: ({ row }) => (
        <span className="text-xs">{formatCairoDateTime(row.original.issuedAt)}</span>
      ),
    },
    {
      id: "status",
      header: "الحالة",
      cell: ({ row }) =>
        row.original.returnedAt ? (
          <Badge variant="outline">مستردة ({row.original.returnCondition})</Badge>
        ) : (
          <Badge>في العهدة</Badge>
        ),
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) =>
        canManage && !row.original.returnedAt ? (
          <Button size="sm" variant="outline" onClick={() => setReturnTarget(row.original)}>
            <RotateCcw className="size-3.5" />
            استرداد
          </Button>
        ) : null,
    },
  ];

  return (
    <>
      <DataTable
        columns={columns}
        data={items}
        emptyTitle="لا توجد عهد مسجلة"
        toolbar={
          canManage ? (
            <div className="flex justify-end">
              <Button size="sm" onClick={() => setOpenIssue(true)}>
                <Plus className="size-4" />
                تسليم عهدة جديدة
              </Button>
            </div>
          ) : null
        }
      />

      <Dialog open={openIssue} onOpenChange={setOpenIssue}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تسليم عهدة لموظف</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleIssue} className="space-y-3">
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
            <div className="grid gap-1">
              <Label>الصنف / الأصل *</Label>
              <Select value={itemId} onValueChange={(v) => setItemId(v ?? "")}>
                <SelectTrigger>
                  <SelectValue>
                    {assetItems.find((a) => a.id === itemId)?.name ?? "اختر الصنف"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {assetItems.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.code} — {a.name} (متاح: {a.quantity})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1">
              <Label>الموظف المستلم *</Label>
              <Select value={holderId} onValueChange={(v) => setHolderId(v ?? "")}>
                <SelectTrigger>
                  <SelectValue>
                    {users.find((u) => u.id === holderId)?.fullName ?? "اختر الموظف"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {users.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1">
              <Label htmlFor="cust-qty">الكمية *</Label>
              <Input
                id="cust-qty"
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="cust-notes">ملاحظات</Label>
              <Input id="cust-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpenIssue(false)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={busy}>
                تسليم العهدة
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!returnTarget} onOpenChange={(o) => !o && setReturnTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>استرداد عهدة: {returnTarget?.itemName}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleReturn} className="space-y-3">
            <div className="grid gap-1">
              <Label htmlFor="ret-cond">حالة العهدة عند الاسترداد *</Label>
              <Input
                id="ret-cond"
                value={returnCondition}
                onChange={(e) => setReturnCondition(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReturnTarget(null)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={busy}>
                تأكيد الاسترداد
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
