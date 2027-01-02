import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { WarehouseSubNav } from "@/modules/warehouse/components/WarehouseSubNav";
import {
  listStockDocumentsQuery,
  listWarehouseOverviewQuery,
} from "@/modules/warehouse/queries/warehouse-queries";
import { StockDocumentsClient } from "@/modules/warehouse/components/StockDocumentsClient";

export default async function WarehouseDocumentsPage() {
  const session = await requirePageSession(["warehouse.document.view", "warehouse.item.view"]);
  const [docs, overview] = await Promise.all([
    listStockDocumentsQuery(),
    listWarehouseOverviewQuery(),
  ]);

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="مستندات المخازن"
    >
      <WarehouseSubNav />
      <StockDocumentsClient
        docs={docs}
        warehouses={overview.warehouses.map((w) => ({ id: w.id, name: w.name }))}
        items={overview.items
          .filter((i) => i.isActive)
          .map((i) => ({ id: i.id, code: i.code, name: i.name, unit: i.unit }))}
        currentUserId={session.user.id}
        canCreate={session.permissions.has("warehouse.document.create")}
        canApprove={session.permissions.has("warehouse.document.approve")}
        canExecute={session.permissions.has("warehouse.document.execute")}
      />
    </AppLayout>
  );
}
