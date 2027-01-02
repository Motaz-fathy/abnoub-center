import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { WarehouseSubNav } from "@/modules/warehouse/components/WarehouseSubNav";
import {
  listCustodiesQuery,
  listWarehouseOverviewQuery,
} from "@/modules/warehouse/queries/warehouse-queries";
import { CustodyClient } from "@/modules/warehouse/components/CustodyClient";

export default async function WarehouseCustodyPage() {
  const session = await requirePageSession(["warehouse.custody.view", "warehouse.item.view"]);
  const [custodyData, overview] = await Promise.all([
    listCustodiesQuery(),
    listWarehouseOverviewQuery(),
  ]);

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="سجل العهد المستديمة"
    >
      <WarehouseSubNav />
      <CustodyClient
        items={custodyData.items}
        warehouses={overview.warehouses.map((w) => ({ id: w.id, name: w.name }))}
        assetItems={overview.items
          .filter((i) => i.isActive)
          .map((i) => ({ id: i.id, code: i.code, name: i.name, quantity: i.quantity }))}
        users={custodyData.activeUsers}
        canManage={session.permissions.has("warehouse.custody.manage")}
      />
    </AppLayout>
  );
}
