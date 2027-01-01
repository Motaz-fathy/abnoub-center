import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { WarehouseSubNav } from "@/modules/warehouse/components/WarehouseSubNav";
import {
  listStockCountsQuery,
  listWarehouseOverviewQuery,
} from "@/modules/warehouse/queries/warehouse-queries";
import { StockCountsClient } from "@/modules/warehouse/components/StockCountsClient";

export default async function WarehouseCountsPage() {
  const session = await requirePageSession(["warehouse.item.view"]);
  const [counts, overview] = await Promise.all([
    listStockCountsQuery(),
    listWarehouseOverviewQuery(),
  ]);

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="الجرد المخزني"
    >
      <WarehouseSubNav />
      <StockCountsClient
        counts={counts}
        defaultWarehouseId={overview.warehouses[0]?.id ?? ""}
        canManage={session.permissions.has("warehouse.count.manage")}
      />
    </AppLayout>
  );
}
