import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { listRolesWithPermissionsQuery } from "@/modules/admin/queries/admin-queries";
import { RolesClient } from "@/modules/admin/components/RolesClient";

export default async function RolesPage() {
  const session = await requirePageSession(["roles.assignment.view", "roles.assignment.manage"]);
  const data = await listRolesWithPermissionsQuery();

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="الأدوار والصلاحيات"
    >
      <RolesClient
        roles={data.roles}
        permissions={data.permissions}
        rolePermissionPairs={data.rolePermissionPairs}
        canManage={session.permissions.has("roles.assignment.manage")}
      />
    </AppLayout>
  );
}
