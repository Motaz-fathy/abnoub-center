import { notFound } from "next/navigation";
import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { getCorrespondenceDetailQuery } from "@/modules/archive/queries/archive-queries";
import { CorrespondenceDetailClient } from "@/modules/archive/components/CorrespondenceDetailClient";

export default async function CorrespondenceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requirePageSession(["archive.letter.view"]);
  const { id } = await params;
  const detail = await getCorrespondenceDetailQuery(session, id);
  if (!detail) notFound();

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title={`مراسلة رقم ${detail.letter.number}`}
    >
      <CorrespondenceDetailClient
        detail={detail}
        currentUserId={session.user.id}
        permissions={Array.from(session.permissions)}
      />
    </AppLayout>
  );
}
