import { AlertTriangle, Boxes, ClipboardCheck, Shield } from "lucide-react";
import { requirePageSession } from "@/lib/page-auth";
import { AppLayout } from "@/components/shared/AppLayout";
import { StatCard } from "@/components/shared/StatCard";
import { PrintHeader } from "@/components/shared/PrintHeader";
import { PrintButton } from "@/modules/members/components/PrintButton";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { WarehouseSubNav } from "@/modules/warehouse/components/WarehouseSubNav";
import { ITEM_TYPE_LABELS } from "@/modules/warehouse/components/warehouse-meta";
import { listWarehouseOverviewQuery } from "@/modules/warehouse/queries/warehouse-queries";

export default async function WarehouseOverviewPage() {
  const session = await requirePageSession(["warehouse.item.view", "warehouse.document.view"]);
  const data = await listWarehouseOverviewQuery();

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="المخازن والعهد"
    >
      <WarehouseSubNav />
      <PrintHeader title="كشف أرصدة المخازن" preparedBy={session.user.fullName} />

      <div className="no-print grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Boxes} label="الأصناف النشطة" value={data.stats.totalItems} />
        <StatCard
          icon={AlertTriangle}
          label="تحت حد إعادة الطلب"
          value={data.stats.lowStockCount}
          tone="red"
        />
        <StatCard
          icon={ClipboardCheck}
          label="مستندات بانتظار الاعتماد"
          value={data.stats.pendingDocsCount}
          tone="amber"
        />
        <StatCard
          icon={Shield}
          label="عهد نشطة حالياً"
          value={data.stats.activeCustodiesCount}
          tone="blue"
        />
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">الأرصدة الحالية للمخزن</CardTitle>
          <PrintButton label="طباعة الأرصدة" />
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>الكود</TableHead>
                  <TableHead>الصنف</TableHead>
                  <TableHead>النوع</TableHead>
                  <TableHead>الوحدة</TableHead>
                  <TableHead>الرصيد الحالي</TableHead>
                  <TableHead>حد إعادة الطلب</TableHead>
                  <TableHead>الحالة</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((it) => (
                  <TableRow key={it.id}>
                    <TableCell className="font-mono text-xs" dir="ltr">
                      {it.code}
                    </TableCell>
                    <TableCell className="font-medium">{it.name}</TableCell>
                    <TableCell className="text-xs">{ITEM_TYPE_LABELS[it.type]}</TableCell>
                    <TableCell className="text-xs">{it.unit}</TableCell>
                    <TableCell className="font-mono text-sm font-bold">{it.quantity}</TableCell>
                    <TableCell className="font-mono text-xs">{it.reorderLevel}</TableCell>
                    <TableCell>
                      {it.isLowStock ? (
                        <Badge variant="destructive">منخفض</Badge>
                      ) : (
                        <Badge variant="outline">متوفر</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </AppLayout>
  );
}
