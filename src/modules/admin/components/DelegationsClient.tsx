"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { type ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { Ban, Plus } from "lucide-react";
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
  createDelegationAction,
  revokeDelegationAction,
} from "@/modules/admin/actions/admin-actions";
import { formatCairoDateTime } from "@/lib/dates";

interface DelegationItem {
  id: string;
  fromUserId: string;
  fromUserName: string;
  toUserId: string;
  toUserName: string;
  permissionKey: string;
  startsAt: Date;
  endsAt: Date;
  reason: string;
  revokedAt: Date | null;
}

interface UserOption {
  id: string;
  fullName: string;
  username: string;
}

const DELEGATABLE_PERMISSIONS = [
  { key: "finance.voucher.approve_final", label: "الاعتماد النهائي لأذون الصرف" },
  { key: "members.member.approve", label: "اعتماد طلبات العضوية" },
  { key: "archive.letter.approve_outgoing", label: "اعتماد المراسلات الصادرة" },
];

export function DelegationsClient({
  items,
  activeUsers,
  currentUserId,
  canManage,
}: {
  items: DelegationItem[];
  activeUsers: UserOption[];
  currentUserId: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [toUserId, setToUserId] = useState("");
  const [permissionKey, setPermissionKey] = useState(DELEGATABLE_PERMISSIONS[0].key);
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await createDelegationAction({
      toUserId,
      permissionKey,
      startsAt,
      endsAt,
      reason,
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم تسجيل التفويض بنجاح");
    setOpen(false);
    setReason("");
    router.refresh();
  }

  async function handleRevoke(id: string) {
    const res = await revokeDelegationAction({ delegationId: id });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم إلغاء التفويض");
    router.refresh();
  }

  const columns: ColumnDef<DelegationItem>[] = [
    { accessorKey: "fromUserName", header: "المفوِّض" },
    { accessorKey: "toUserName", header: "المفوَّض إليه" },
    {
      accessorKey: "permissionKey",
      header: "الصلاحية",
      cell: ({ row }) => {
        const found = DELEGATABLE_PERMISSIONS.find((p) => p.key === row.original.permissionKey);
        return found ? found.label : row.original.permissionKey;
      },
    },
    {
      id: "period",
      header: "الفترة",
      cell: ({ row }) => (
        <div className="text-xs">
          <div>من: {formatCairoDateTime(row.original.startsAt)}</div>
          <div>إلى: {formatCairoDateTime(row.original.endsAt)}</div>
        </div>
      ),
    },
    { accessorKey: "reason", header: "السبب" },
    {
      id: "status",
      header: "الحالة",
      cell: ({ row }) => {
        const d = row.original;
        const now = new Date();
        if (d.revokedAt) return <Badge variant="destructive">ملغى</Badge>;
        if (new Date(d.endsAt) < now) return <Badge variant="outline">منتهي</Badge>;
        if (new Date(d.startsAt) > now) return <Badge variant="secondary">مجدول</Badge>;
        return <Badge>سارٍ الآن</Badge>;
      },
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => {
        const d = row.original;
        const isActiveOrFuture = !d.revokedAt && new Date(d.endsAt) >= new Date();
        if (!canManage || !isActiveOrFuture) return null;
        return (
          <Button variant="destructive" size="sm" onClick={() => handleRevoke(d.id)}>
            <Ban className="size-3.5" />
            إلغاء
          </Button>
        );
      },
    },
  ];

  const eligibleRecipients = activeUsers.filter((u) => u.id !== currentUserId);

  return (
    <>
      <DataTable
        columns={columns}
        data={items}
        emptyTitle="لا توجد تفويضات مسجلة"
        toolbar={
          canManage ? (
            <div className="flex justify-end">
              <Button onClick={() => setOpen(true)}>
                <Plus className="size-4" />
                تفويض جديد
              </Button>
            </div>
          ) : null
        }
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>منح تفويض اعتماد مؤقت</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid gap-1.5">
              <Label>المفوَّض إليه</Label>
              <Select value={toUserId} onValueChange={(v) => setToUserId(v ?? "")}>
                <SelectTrigger>
                  <SelectValue>
                    {eligibleRecipients.find((u) => u.id === toUserId)?.fullName ??
                      "اختر المستخدم..."}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {eligibleRecipients.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.fullName} (@{u.username})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label>الصلاحية المفوّضة</Label>
              <Select value={permissionKey} onValueChange={(v) => setPermissionKey(v ?? "")}>
                <SelectTrigger>
                  <SelectValue>
                    {DELEGATABLE_PERMISSIONS.find((p) => p.key === permissionKey)?.label ??
                      permissionKey}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {DELEGATABLE_PERMISSIONS.map((p) => (
                    <SelectItem key={p.key} value={p.key}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="del-start">من تاريخ ووقت</Label>
                <Input
                  id="del-start"
                  type="datetime-local"
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                  required
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="del-end">إلى تاريخ ووقت</Label>
                <Input
                  id="del-end"
                  type="datetime-local"
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="del-reason">السبب</Label>
              <Input
                id="del-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="مثال: سفر أو إجازة رئيس المجلس"
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={submitting || !toUserId}>
                {submitting ? "جاري الحفظ..." : "منح التفويض"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
