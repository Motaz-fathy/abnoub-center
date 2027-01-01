"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { type ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { Plus } from "lucide-react";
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
import {
  createItemAction,
  toggleItemActiveAction,
} from "@/modules/warehouse/actions/warehouse-actions";
import { ITEM_TYPE_LABELS } from "@/modules/warehouse/components/warehouse-meta";

interface ItemRow {
  id: string;
  code: string;
  name: string;
  unit: string;
  type: string;
  reorderLevel: number;
  quantity: number;
  isActive: boolean;
}

export function ItemsClient({ items, canManage }: { items: ItemRow[]; canManage: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("قطعة");
  const [type, setType] = useState<"CONSUMABLE" | "ASSET">("CONSUMABLE");
  const [reorderLevel, setReorderLevel] = useState("5");
  const [busy, setBusy] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await createItemAction({
      code,
      name,
      unit,
      type,
      reorderLevel: Number(reorderLevel) || 0,
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تمت إضافة الصنف بنجاح");
    setOpen(false);
    setCode("");
    setName("");
    router.refresh();
  }

  async function handleToggle(itemId: string, nextActive: boolean) {
    const reason = window.prompt(
      nextActive ? "اكتب سبب إعادة تفعيل الصنف:" : "اكتب سبب تعطيل الصنف (إلزامي للتدقيق):",
    );
    if (!reason || reason.trim().length < 3) {
      if (reason !== null) toast.error("يجب كتابة سبب واضح (3 أحرف على الأقل)");
      return;
    }
    const res = await toggleItemActiveAction({
      itemId,
      isActive: nextActive,
      reason: reason.trim(),
    });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(nextActive ? "تم تفعيل الصنف" : "تم تعطيل الصنف");
    router.refresh();
  }

  const columns: ColumnDef<ItemRow>[] = [
    {
      accessorKey: "code",
      header: "الكود",
      cell: ({ row }) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.original.code}
        </span>
      ),
    },
    { accessorKey: "name", header: "اسم الصنف" },
    {
      accessorKey: "type",
      header: "النوع",
      cell: ({ row }) => <Badge variant="outline">{ITEM_TYPE_LABELS[row.original.type]}</Badge>,
    },
    { accessorKey: "unit", header: "الوحدة" },
    { accessorKey: "quantity", header: "الرصيد" },
    { accessorKey: "reorderLevel", header: "حد الطلب" },
    {
      accessorKey: "isActive",
      header: "الحالة",
      cell: ({ row }) => (
        <Badge variant={row.original.isActive ? "default" : "destructive"}>
          {row.original.isActive ? "نشط" : "معطّل"}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) =>
        canManage ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleToggle(row.original.id, !row.original.isActive)}
          >
            {row.original.isActive ? "تعطيل" : "تفعيل"}
          </Button>
        ) : null,
    },
  ];

  return (
    <>
      <DataTable
        columns={columns}
        data={items}
        emptyTitle="لا توجد أصناف مسجلة"
        toolbar={
          canManage ? (
            <div className="flex justify-end">
              <Button size="sm" onClick={() => setOpen(true)}>
                <Plus className="size-4" />
                إضافة صنف جديد
              </Button>
            </div>
          ) : null
        }
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>إضافة صنف مخزني</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1">
              <Label htmlFor="it-code">الكود *</Label>
              <Input
                id="it-code"
                dir="ltr"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="ITM-005"
                required
              />
            </div>
            <div className="grid gap-1">
              <Label>النوع</Label>
              <Select value={type} onValueChange={(v) => setType((v as typeof type) ?? "CONSUMABLE")}>
                <SelectTrigger>
                  <SelectValue>{ITEM_TYPE_LABELS[type]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CONSUMABLE">مستهلك</SelectItem>
                  <SelectItem value="ASSET">عهدة / أصل</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1 sm:col-span-2">
              <Label htmlFor="it-name">اسم الصنف *</Label>
              <Input id="it-name" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="it-unit">الوحدة *</Label>
              <Input id="it-unit" value={unit} onChange={(e) => setUnit(e.target.value)} required />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="it-reorder">حد إعادة الطلب</Label>
              <Input
                id="it-reorder"
                type="number"
                min={0}
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
              />
            </div>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={busy}>
                حفظ
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
