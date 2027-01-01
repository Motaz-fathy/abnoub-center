import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { WarehouseSubNav } from "@/modules/warehouse/components/WarehouseSubNav";
import { listWarehouseOverviewQuery } from "@/modules/warehouse/queries/warehouse-queries";
import { ItemsClient } from "@/modules/warehouse/components/ItemsClient";

export default async function WarehouseItemsPage() {
  const session = await requirePageSession(["warehouse.item.view"]);
  const data = await listWarehouseOverviewQuery();

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="دليل الأصناف المخزنية"
    >
      <WarehouseSubNav />
      <ItemsClient
        items={data.items}
        canManage={session.permissions.has("warehouse.item.manage")}
      />
    </AppLayout>
  );
}
