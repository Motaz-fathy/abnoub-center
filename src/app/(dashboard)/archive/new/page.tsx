import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import {
  listPartiesQuery,
  listRecentIncomingForReplyQuery,
} from "@/modules/archive/queries/archive-queries";
import { NewCorrespondenceClient } from "@/modules/archive/components/NewCorrespondenceClient";

export default async function NewCorrespondencePage({
  searchParams,
}: {
  searchParams: Promise<{ replyToId?: string }>;
}) {
  const session = await requirePageSession(["archive.letter.register"]);
  const sp = await searchParams;
  const [parties, incomingList] = await Promise.all([
    listPartiesQuery(),
    listRecentIncomingForReplyQuery(),
  ]);

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="قيد مراسلة جديدة"
    >
      <NewCorrespondenceClient
        initialParties={parties.filter((p) => p.isActive).map((p) => ({ id: p.id, name: p.name }))}
        incomingList={incomingList}
        initialReplyToId={sp.replyToId}
      />
    </AppLayout>
  );
}
