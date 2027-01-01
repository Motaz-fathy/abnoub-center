"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { type ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { LockOpen, Plus, Search, Shield, UserCheck, UserX } from "lucide-react";
import { DataTable } from "@/components/shared/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  assignRolesAction,
  createUserAction,
  toggleUserActiveAction,
  unlockUserAction,
} from "@/modules/admin/actions/admin-actions";
import { formatCairoDateTime } from "@/lib/dates";

export interface UserItem {
  id: string;
  username: string;
  fullName: string;
  isActive: boolean;
  deactivationReason: string | null;
  failedAttempts: number;
  lockedUntil: Date | null;
  mustChangePassword: boolean;
  version: number;
  createdAt: Date;
  roles: { id: string; key: string; nameAr: string }[];
}

export interface RoleOption {
  id: string;
  key: string;
  nameAr: string;
}

interface UsersClientProps {
  items: UserItem[];
  total: number;
  page: number;
  pageSize: number;
  allRoles: RoleOption[];
  currentUserId: string;
  canManageUsers: boolean;
  canManageRoles: boolean;
}

export function UsersClient({
  items,
  total,
  page,
  pageSize,
  allRoles,
  currentUserId,
  canManageUsers,
  canManageRoles,
}: UsersClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(searchParams.get("search") ?? "");

  // Create User Dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [newUsername, setNewUsername] = useState("");
  const [newFullName, setNewFullName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRoleIds, setNewRoleIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Assign Roles Dialog
  const [rolesTarget, setRolesTarget] = useState<UserItem | null>(null);
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);

  // Toggle Active Dialog
  const [activeTarget, setActiveTarget] = useState<UserItem | null>(null);
  const [reason, setReason] = useState("");

  function updateQuery(next: Record<string, string | number | undefined>) {
    const sp = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(next)) {
      if (v === undefined || v === "") sp.delete(k);
      else sp.set(k, String(v));
    }
    router.push(`/admin/users?${sp.toString()}`);
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await createUserAction({
      username: newUsername,
      fullName: newFullName,
      password: newPassword,
      roleIds: newRoleIds,
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم إنشاء المستخدم بنجاح");
    setCreateOpen(false);
    setNewUsername("");
    setNewFullName("");
    setNewPassword("");
    setNewRoleIds([]);
    router.refresh();
  }

  async function handleAssignRoles() {
    if (!rolesTarget) return;
    setSubmitting(true);
    const res = await assignRolesAction({
      userId: rolesTarget.id,
      roleIds: selectedRoleIds,
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم تحديث أدوار المستخدم");
    setRolesTarget(null);
    router.refresh();
  }

  async function handleToggleActive(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTarget) return;
    setSubmitting(true);
    const res = await toggleUserActiveAction({
      userId: activeTarget.id,
      isActive: !activeTarget.isActive,
      reason,
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(activeTarget.isActive ? "تم إيقاف الحساب" : "تم تفعيل الحساب");
    setActiveTarget(null);
    setReason("");
    router.refresh();
  }

  async function handleUnlock(userId: string) {
    const res = await unlockUserAction({ userId });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم فك قفل الحساب");
    router.refresh();
  }

  const columns: ColumnDef<UserItem>[] = [
    {
      accessorKey: "fullName",
      header: "الاسم الكامل",
      cell: ({ row }) => (
        <div>
          <div className="font-medium">{row.original.fullName}</div>
          <div className="text-muted-foreground text-xs" dir="ltr">
            @{row.original.username}
          </div>
        </div>
      ),
    },
    {
      id: "roles",
      header: "الأدوار",
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-1">
          {row.original.roles.map((r) => (
            <Badge key={r.id} variant="secondary">
              {r.nameAr}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      id: "status",
      header: "الحالة",
      cell: ({ row }) => {
        const isLocked =
          row.original.lockedUntil && new Date(row.original.lockedUntil) > new Date();
        return (
          <div className="flex flex-wrap gap-1">
            <Badge variant={row.original.isActive ? "default" : "destructive"}>
              {row.original.isActive ? "نشط" : "موقوف"}
            </Badge>
            {isLocked && <Badge variant="outline">مقفل مؤقتاً</Badge>}
            {row.original.mustChangePassword && (
              <Badge variant="outline">تغيير كلمة المرور مطلوب</Badge>
            )}
          </div>
        );
      },
    },
    {
      id: "createdAt",
      header: "تاريخ الإنشاء",
      cell: ({ row }) => (
        <span className="text-muted-foreground text-xs">
          {formatCairoDateTime(row.original.createdAt)}
        </span>
      ),
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => {
        const u = row.original;
        const isSelf = u.id === currentUserId;
        const isLocked = u.lockedUntil && new Date(u.lockedUntil) > new Date();
        return (
          <div className="flex items-center justify-end gap-1">
            {canManageRoles && !isSelf && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setRolesTarget(u);
                  setSelectedRoleIds(u.roles.map((r) => r.id));
                }}
              >
                <Shield className="size-3.5" />
                الأدوار
              </Button>
            )}
            {canManageUsers && isLocked && (
              <Button variant="outline" size="sm" onClick={() => handleUnlock(u.id)}>
                <LockOpen className="size-3.5" />
                فك القفل
              </Button>
            )}
            {canManageUsers && !isSelf && (
              <Button
                variant={u.isActive ? "destructive" : "outline"}
                size="sm"
                onClick={() => {
                  setActiveTarget(u);
                  setReason("");
                }}
              >
                {u.isActive ? (
                  <>
                    <UserX className="size-3.5" />
                    إيقاف
                  </>
                ) : (
                  <>
                    <UserCheck className="size-3.5" />
                    تفعيل
                  </>
                )}
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <>
      <DataTable
        columns={columns}
        data={items}
        emptyTitle="لا يوجد مستخدمون مطابقون للبحث"
        pagination={{
          page,
          pageSize,
          total,
          onPageChange: (next) => updateQuery({ page: next }),
        }}
        toolbar={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateQuery({ search, page: 1 });
              }}
              className="flex flex-1 items-center gap-2 sm:max-w-sm"
            >
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث بالاسم أو اسم المستخدم..."
              />
              <Button type="submit" variant="outline" size="icon" aria-label="بحث">
                <Search className="size-4" />
              </Button>
            </form>
            {canManageUsers && (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="size-4" />
                مستخدم جديد
              </Button>
            )}
          </div>
        }
      />

      {/* Create User Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>إنشاء حساب مستخدم جديد</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateUser} className="space-y-4">
            <div className="grid gap-1.5">
              <Label htmlFor="new-username">اسم المستخدم (إنجليزي)</Label>
              <Input
                id="new-username"
                dir="ltr"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="new-fullname">الاسم الكامل</Label>
              <Input
                id="new-fullname"
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="new-password">كلمة المرور الأولية (10 أحرف على الأقل)</Label>
              <Input
                id="new-password"
                type="password"
                dir="ltr"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label>الأدوار</Label>
              <div className="grid max-h-48 gap-2 overflow-y-auto rounded-md border p-3">
                {allRoles.map((r) => {
                  const checked = newRoleIds.includes(r.id);
                  return (
                    <label key={r.id} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(val) => {
                          setNewRoleIds((prev) =>
                            val ? [...prev, r.id] : prev.filter((id) => id !== r.id),
                          );
                        }}
                      />
                      <span>{r.nameAr}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "جاري الحفظ..." : "إنشاء الحساب"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Assign Roles Dialog */}
      <Dialog open={!!rolesTarget} onOpenChange={(o) => !o && setRolesTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تعديل أدوار: {rolesTarget?.fullName}</DialogTitle>
          </DialogHeader>
          <div className="grid max-h-60 gap-2 overflow-y-auto rounded-md border p-3">
            {allRoles.map((r) => {
              const checked = selectedRoleIds.includes(r.id);
              return (
                <label key={r.id} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={checked}
                    onCheckedChange={(val) => {
                      setSelectedRoleIds((prev) =>
                        val ? [...prev, r.id] : prev.filter((id) => id !== r.id),
                      );
                    }}
                  />
                  <span>{r.nameAr}</span>
                </label>
              );
            })}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRolesTarget(null)}>
              إلغاء
            </Button>
            <Button onClick={handleAssignRoles} disabled={submitting}>
              {submitting ? "جاري الحفظ..." : "حفظ الأدوار"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Deactivate / Activate Dialog */}
      <Dialog open={!!activeTarget} onOpenChange={(o) => !o && setActiveTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {activeTarget?.isActive ? "إيقاف حساب" : "تفعيل حساب"}: {activeTarget?.fullName}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleToggleActive} className="space-y-4">
            <div className="grid gap-1.5">
              <Label htmlFor="toggle-reason">السبب (إلزامي للتدقيق)</Label>
              <Input
                id="toggle-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="اكتب سبب الإجراء..."
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setActiveTarget(null)}>
                إلغاء
              </Button>
              <Button
                type="submit"
                variant={activeTarget?.isActive ? "destructive" : "default"}
                disabled={submitting}
              >
                {submitting ? "جاري التنفيذ..." : "تأكيد"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
