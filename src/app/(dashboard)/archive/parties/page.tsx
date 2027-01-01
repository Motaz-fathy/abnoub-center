import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { listPartiesQuery } from "@/modules/archive/queries/archive-queries";
import { PartiesClient } from "@/modules/archive/components/PartiesClient";

export default async function ArchivePartiesPage() {
  const session = await requirePageSession(["archive.letter.view"]);
  const items = await listPartiesQuery();

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="الجهات الخارجية (الأرشيف)"
    >
      <PartiesClient
        items={items}
        canManage={session.permissions.has("archive.letter.register")}
      />
    </AppLayout>
  );
}
