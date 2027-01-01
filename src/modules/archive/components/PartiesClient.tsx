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
  createPartyAction,
  togglePartyActiveAction,
} from "@/modules/archive/actions/archive-actions";
import { PARTY_TYPE_LABELS } from "@/modules/archive/components/archive-meta";

interface PartyItem {
  id: string;
  name: string;
  type: string;
  phone: string | null;
  address: string | null;
  isActive: boolean;
}

export function PartiesClient({
  items,
  canManage,
}: {
  items: PartyItem[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<
    "MINISTRY" | "DIRECTORATE" | "GOVERNMENT" | "CLUB_CENTER" | "SUPPLIER" | "INDIVIDUAL" | "OTHER"
  >("GOVERNMENT");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await createPartyAction({
      name,
      type,
      phone: phone || null,
      address: address || null,
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تمت إضافة الجهة بنجاح");
    setOpen(false);
    setName("");
    setPhone("");
    setAddress("");
    router.refresh();
  }

  async function handleToggle(partyId: string, nextActive: boolean) {
    const reason = window.prompt(
      nextActive ? "اكتب سبب تفعيل الجهة:" : "اكتب سبب إيقاف الجهة (إلزامي للتدقيق):",
    );
    if (!reason || reason.trim().length < 3) {
      if (reason !== null) toast.error("يجب كتابة سبب واضح (3 أحرف على الأقل)");
      return;
    }
    const res = await togglePartyActiveAction({
      partyId,
      isActive: nextActive,
      reason: reason.trim(),
    });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(nextActive ? "تم تفعيل الجهة" : "تم إيقاف الجهة");
    router.refresh();
  }

  const columns: ColumnDef<PartyItem>[] = [
    { accessorKey: "name", header: "اسم الجهة" },
    {
      accessorKey: "type",
      header: "التصنيف",
      cell: ({ row }) => <Badge variant="outline">{PARTY_TYPE_LABELS[row.original.type] ?? row.original.type}</Badge>,
    },
    {
      accessorKey: "phone",
      header: "الهاتف",
      cell: ({ row }) => <span dir="ltr">{row.original.phone || "—"}</span>,
    },
    {
      accessorKey: "address",
      header: "العنوان",
      cell: ({ row }) => row.original.address || "—",
    },
    {
      accessorKey: "isActive",
      header: "الحالة",
      cell: ({ row }) => (
        <Badge variant={row.original.isActive ? "default" : "destructive"}>
          {row.original.isActive ? "نشطة" : "موقوفة"}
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
            {row.original.isActive ? "إيقاف" : "تفعيل"}
          </Button>
        ) : null,
    },
  ];

  return (
    <>
      <DataTable
        columns={columns}
        data={items}
        emptyTitle="لا توجد جهات مسجلة"
        toolbar={
          canManage ? (
            <div className="flex justify-end">
              <Button onClick={() => setOpen(true)}>
                <Plus className="size-4" />
                إضافة جهة
              </Button>
            </div>
          ) : null
        }
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>إضافة جهة خارجية</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid gap-1.5">
              <Label htmlFor="p-name">اسم الجهة *</Label>
              <Input id="p-name" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="grid gap-1.5">
              <Label>التصنيف</Label>
              <Select value={type} onValueChange={(v) => setType((v as typeof type) ?? "GOVERNMENT")}>
                <SelectTrigger>
                  <SelectValue>{PARTY_TYPE_LABELS[type]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(PARTY_TYPE_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="p-phone">الهاتف</Label>
              <Input id="p-phone" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="p-addr">العنوان</Label>
              <Input id="p-addr" value={address} onChange={(e) => setAddress(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "جاري الحفظ..." : "حفظ"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
