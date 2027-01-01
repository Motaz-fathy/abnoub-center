import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import {
  listCorrespondencesQuery,
  listPartiesQuery,
} from "@/modules/archive/queries/archive-queries";
import { ArchiveListClient } from "@/modules/archive/components/ArchiveListClient";

export default async function ArchivePage({
  searchParams,
}: {
  searchParams: Promise<{
    direction?: string;
    status?: string;
    priority?: string;
    partyId?: string;
    search?: string;
    page?: string;
  }>;
}) {
  const session = await requirePageSession(["archive.letter.view"]);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);

  const [data, parties] = await Promise.all([
    listCorrespondencesQuery(session, {
      direction:
        sp.direction === "INCOMING" || sp.direction === "OUTGOING" ? sp.direction : "ALL",
      status: sp.status,
      priority: sp.priority,
      partyId: sp.partyId,
      search: sp.search,
      page,
      pageSize: 15,
    }),
    listPartiesQuery(),
  ]);

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="الأرشيف والمراسلات"
    >
      <ArchiveListClient
        items={data.items}
        total={data.total}
        page={data.page}
        pageSize={data.pageSize}
        stats={data.stats}
        parties={parties.map((p) => ({ id: p.id, name: p.name }))}
        preparedBy={session.user.fullName}
        canRegister={session.permissions.has("archive.letter.register")}
      />
    </AppLayout>
  );
}
