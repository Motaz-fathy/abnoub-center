import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { listMembershipSettingsQuery } from "@/modules/members/queries/member-queries";
import { MemberWizard } from "@/modules/members/components/MemberWizard";

export default async function NewMemberPage() {
  const session = await requirePageSession(["members.member.create"]);
  const { categories } = await listMembershipSettingsQuery();

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="تسجيل طلب عضوية جديد"
    >
      <MemberWizard
        categories={categories
          .filter((c) => c.isActive)
          .map((c) => ({
            id: c.id,
            key: c.key,
            nameAr: c.nameAr,
            fee: c.fee,
            durationMonths: c.durationMonths,
            minAge: c.minAge,
            maxAge: c.maxAge,
          }))}
      />
    </AppLayout>
  );
}
