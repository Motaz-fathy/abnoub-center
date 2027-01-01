"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { type ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { KeyRound, LockOpen, Pencil, Plus, Search, Shield, Trash2, UserCheck, UserX } from "lucide-react";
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
  deleteUserAction,
  resetUserPasswordAction,
  toggleUserActiveAction,
  unlockUserAction,
  updateUserAction,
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

  // Edit User Dialog
  const [editTarget, setEditTarget] = useState<UserItem | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editUsername, setEditUsername] = useState("");

  // Reset Password Dialog
  const [resetTarget, setResetTarget] = useState<UserItem | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(false);

  // Delete Dialog
  const [deleteTarget, setDeleteTarget] = useState<UserItem | null>(null);
  const [deleteReason, setDeleteReason] = useState("");

  function generatePassword(): string {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
    const bytes = crypto.getRandomValues(new Uint32Array(14));
    return Array.from(bytes, (n) => alphabet[n % alphabet.length]).join("");
  }

  async function handleEditUser(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    setSubmitting(true);
    const res = await updateUserAction({
      userId: editTarget.id,
      fullName: editFullName,
      username: editUsername,
      version: editTarget.version,
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم تحديث بيانات المستخدم");
    setEditTarget(null);
    router.refresh();
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    setSubmitting(true);
    const res = await resetUserPasswordAction({
      userId: resetTarget.id,
      newPassword: resetPassword,
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم تعيين كلمة المرور — سيُطلب من المستخدم تغييرها عند الدخول");
    setResetTarget(null);
    setResetPassword("");
    router.refresh();
  }

  async function handleDeleteUser(e: React.FormEvent) {
    e.preventDefault();
    if (!deleteTarget) return;
    setSubmitting(true);
    const res = await deleteUserAction({ userId: deleteTarget.id, reason: deleteReason });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم حذف الحساب");
    setDeleteTarget(null);
    setDeleteReason("");
    router.refresh();
  }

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
            {canManageUsers && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setEditTarget(u);
                  setEditFullName(u.fullName);
                  setEditUsername(u.username);
                }}
              >
                <Pencil className="size-3.5" />
                تعديل
              </Button>
            )}
            {canManageUsers && !isSelf && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setResetTarget(u);
                  setResetPassword("");
                  setShowResetPassword(false);
                }}
              >
                <KeyRound className="size-3.5" />
                كلمة المرور
              </Button>
            )}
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
            {canManageUsers && !isSelf && (
              <Button
                variant="outline"
                size="sm"
                className="text-destructive"
                onClick={() => {
                  setDeleteTarget(u);
                  setDeleteReason("");
                }}
              >
                <Trash2 className="size-3.5" />
                حذف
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
              <Label htmlFor="new-username">اسم المستخدم (عربي أو إنجليزي)</Label>
              <Input
                id="new-username"
                dir="auto"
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
                dir="auto"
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

      {/* Edit User Dialog */}
      <Dialog open={!!editTarget} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تعديل بيانات الحساب</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleEditUser} className="space-y-4">
            <div className="grid gap-1.5">
              <Label htmlFor="edit-fullname">الاسم الكامل</Label>
              <Input
                id="edit-fullname"
                value={editFullName}
                onChange={(e) => setEditFullName(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="edit-username">اسم المستخدم (عربي أو إنجليزي)</Label>
              <Input
                id="edit-username"
                dir="auto"
                value={editUsername}
                onChange={(e) => setEditUsername(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "جاري الحفظ..." : "حفظ التعديلات"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={!!resetTarget} onOpenChange={(o) => !o && setResetTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تعيين كلمة مرور جديدة: {resetTarget?.fullName}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="grid gap-1.5">
              <Label htmlFor="reset-password">كلمة المرور الجديدة (10 أحرف على الأقل، تقبل العربية)</Label>
              <div className="flex gap-2">
                <Input
                  id="reset-password"
                  type={showResetPassword ? "text" : "password"}
                  dir="auto"
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  required
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowResetPassword((v) => !v)}
                >
                  {showResetPassword ? "إخفاء" : "إظهار"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setResetPassword(generatePassword());
                    setShowResetPassword(true);
                  }}
                >
                  توليد
                </Button>
              </div>
              <p className="text-muted-foreground text-xs">
                سيُجبر المستخدم على تغييرها عند أول دخول، وستُنهى جلساته الحالية.
              </p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setResetTarget(null)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "جاري التنفيذ..." : "تعيين كلمة المرور"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete User Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>حذف الحساب: {deleteTarget?.fullName}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleDeleteUser} className="space-y-4">
            <p className="text-muted-foreground text-sm">
              يُحذف الحساب نهائياً فقط إذا لم يكن له أي سجل عمليات. إن كان له نشاط مسجّل فاستخدم «إيقاف».
            </p>
            <div className="grid gap-1.5">
              <Label htmlFor="delete-reason">سبب الحذف (إلزامي للتدقيق)</Label>
              <Input
                id="delete-reason"
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
                إلغاء
              </Button>
              <Button type="submit" variant="destructive" disabled={submitting}>
                {submitting ? "جاري الحذف..." : "حذف نهائي"}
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
