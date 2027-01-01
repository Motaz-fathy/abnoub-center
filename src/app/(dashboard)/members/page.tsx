import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import {
  listMembershipSettingsQuery,
  listMembersQuery,
} from "@/modules/members/queries/member-queries";
import { MembersListClient } from "@/modules/members/components/MembersListClient";

export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; status?: string; categoryId?: string; page?: string }>;
}) {
  const session = await requirePageSession(["members.member.view"]);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);

  const [data, settingsData] = await Promise.all([
    listMembersQuery(session, {
      search: sp.search,
      status: sp.status,
      categoryId: sp.categoryId,
      page,
      pageSize: 15,
    }),
    listMembershipSettingsQuery(),
  ]);

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="العضويات والاشتراكات"
    >
      <MembersListClient
        items={data.items}
        total={data.total}
        page={data.page}
        pageSize={data.pageSize}
        stats={data.stats}
        categories={settingsData.categories.map((c) => ({ id: c.id, nameAr: c.nameAr }))}
        canCreate={session.permissions.has("members.member.create")}
        canManageSettings={session.permissions.has("members.settings.manage")}
      />
    </AppLayout>
  );
}
