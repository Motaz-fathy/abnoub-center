import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { listMembershipSettingsQuery } from "@/modules/members/queries/member-queries";
import { MemberSettingsClient } from "@/modules/members/components/MemberSettingsClient";

export default async function MemberSettingsPage() {
  const session = await requirePageSession(["members.settings.manage"]);
  const data = await listMembershipSettingsQuery();

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="إعدادات العضويات والاشتراكات"
    >
      <MemberSettingsClient categories={data.categories} requirements={data.requirements} />
    </AppLayout>
  );
}
