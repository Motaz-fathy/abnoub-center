import { notFound } from "next/navigation";
import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { getMemberProfileQuery } from "@/modules/members/queries/member-queries";
import { MemberProfileClient } from "@/modules/members/components/MemberProfileClient";

export default async function MemberProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requirePageSession(["members.member.view"]);
  const { id } = await params;

  const profile = await getMemberProfileQuery(session, id);
  if (!profile) {
    notFound();
  }

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title={`ملف العضو: ${profile.member.fullName}`}
    >
      <MemberProfileClient
        profile={profile}
        currentUserId={session.user.id}
        permissions={Array.from(session.permissions)}
      />
    </AppLayout>
  );
}
