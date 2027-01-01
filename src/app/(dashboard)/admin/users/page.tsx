import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { listRolesWithPermissionsQuery, listUsersQuery } from "@/modules/admin/queries/admin-queries";
import { UsersClient } from "@/modules/admin/components/UsersClient";

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string }>;
}) {
  const session = await requirePageSession(["users.account.view", "users.account.manage"]);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);

  const [usersData, rolesData] = await Promise.all([
    listUsersQuery({ search: sp.search, page, pageSize: 15 }),
    listRolesWithPermissionsQuery(),
  ]);

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="إدارة المستخدمين"
    >
      <UsersClient
        items={usersData.items}
        total={usersData.total}
        page={usersData.page}
        pageSize={usersData.pageSize}
        allRoles={rolesData.roles.map((r) => ({ id: r.id, key: r.key, nameAr: r.nameAr }))}
        currentUserId={session.user.id}
        canManageUsers={session.permissions.has("users.account.manage")}
        canManageRoles={session.permissions.has("roles.assignment.manage")}
      />
    </AppLayout>
  );
}
