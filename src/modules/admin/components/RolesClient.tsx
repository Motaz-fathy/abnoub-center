"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { toggleRolePermissionAction } from "@/modules/admin/actions/admin-actions";
import { isPermissionAllowedForRole } from "@/lib/permissions";

interface RoleItem {
  id: string;
  key: string;
  nameAr: string;
  descriptionAr: string | null;
  category: string;
}

interface PermItem {
  id: string;
  key: string;
  nameAr: string;
  module: string;
}

interface RolesClientProps {
  roles: RoleItem[];
  permissions: PermItem[];
  rolePermissionPairs: string[];
  canManage: boolean;
}

export function RolesClient({
  roles,
  permissions,
  rolePermissionPairs,
  canManage,
}: RolesClientProps) {
  const router = useRouter();
  const [pairs, setPairs] = useState(() => new Set(rolePermissionPairs));
  const [selectedRoleId, setSelectedRoleId] = useState(roles[0]?.id ?? "");

  const selectedRole = roles.find((r) => r.id === selectedRoleId);
  const modules = Array.from(new Set(permissions.map((p) => p.module)));

  async function handleToggle(roleId: string, permissionId: string, nextChecked: boolean) {
    const key = `${roleId}:${permissionId}`;
    const res = await toggleRolePermissionAction({
      roleId,
      permissionId,
      enabled: nextChecked,
    });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setPairs((prev) => {
      const next = new Set(prev);
      if (nextChecked) next.add(key);
      else next.delete(key);
      return next;
    });
    toast.success("تم تحديث الصلاحية");
    router.refresh();
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">الأدوار ومجموعات الصلاحيات</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-1.5">
          {roles.map((role) => (
            <button
              key={role.id}
              type="button"
              onClick={() => setSelectedRoleId(role.id)}
              className={`flex items-center justify-between rounded-md border px-3 py-2 text-start text-sm transition ${
                role.id === selectedRoleId
                  ? "border-primary bg-primary/10 font-semibold"
                  : "hover:bg-muted"
              }`}
            >
              <span>{role.nameAr}</span>
              <Badge variant="outline" className="text-[10px]">
                {role.category === "BASE" ? "أساسي" : "قسم"}
              </Badge>
            </button>
          ))}
        </CardContent>
      </Card>

      {selectedRole && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{selectedRole.nameAr}</CardTitle>
            {selectedRole.descriptionAr && (
              <CardDescription>{selectedRole.descriptionAr}</CardDescription>
            )}
          </CardHeader>
          <CardContent className="space-y-5">
            {modules.map((mod) => {
              const modPerms = permissions.filter((p) => p.module === mod);
              return (
                <div key={mod} className="space-y-2 rounded-lg border p-3">
                  <div className="text-primary text-xs font-bold uppercase">{mod}</div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {modPerms.map((perm) => {
                      const pairKey = `${selectedRole.id}:${perm.id}`;
                      const checked = pairs.has(pairKey);
                      const allowedByPolicy = isPermissionAllowedForRole(
                        selectedRole.key,
                        perm.key,
                      );
                      return (
                        <label
                          key={perm.id}
                          className={`flex items-start gap-2 rounded p-1.5 text-sm ${
                            !allowedByPolicy ? "opacity-50" : ""
                          }`}
                        >
                          <Checkbox
                            checked={checked}
                            disabled={!canManage || !allowedByPolicy}
                            onCheckedChange={(val) =>
                              handleToggle(selectedRole.id, perm.id, Boolean(val))
                            }
                          />
                          <div className="leading-tight">
                            <div>{perm.nameAr}</div>
                            <div className="text-muted-foreground text-[11px]" dir="ltr">
                              {perm.key}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
