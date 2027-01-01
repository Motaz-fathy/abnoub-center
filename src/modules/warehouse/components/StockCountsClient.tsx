"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Plus, Save } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  createStockCountAction,
  finalizeStockCountAction,
  updateStockCountLinesAction,
} from "@/modules/warehouse/actions/warehouse-actions";

interface StockCountItem {
  id: string;
  warehouseName: string;
  date: string;
  status: string;
  notes: string | null;
  lines: {
    id: string;
    itemCode: string;
    itemName: string;
    itemUnit: string;
    systemQuantity: number;
    countedQuantity: number;
    difference: number;
  }[];
}

export function StockCountsClient({
  counts,
  defaultWarehouseId,
  canManage,
}: {
  counts: StockCountItem[];
  defaultWarehouseId: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const todayStr = useMemo(
    () =>
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Cairo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date()),
    [],
  );
  const [drafts, setDrafts] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);

  async function handleStartCount() {
    if (!defaultWarehouseId) return;
    setBusy(true);
    const res = await createStockCountAction({
      warehouseId: defaultWarehouseId,
      date: todayStr,
      notes: "جرد فعلي دوري للمخزن",
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم فتح محضر جرد جديد بأرصدة النظام الحالية");
    router.refresh();
  }

  async function handleSaveLines(count: StockCountItem) {
    setBusy(true);
    const res = await updateStockCountLinesAction({
      stockCountId: count.id,
      lines: count.lines.map((l) => ({
        lineId: l.id,
        countedQuantity: drafts[l.id] ?? l.countedQuantity,
      })),
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم حفظ كميات الجرد الفعلية");
    router.refresh();
  }

  async function handleFinalize(countId: string) {
    setBusy(true);
    const res = await finalizeStockCountAction({ stockCountId: countId });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(
      res.data.adjustDocNumber
        ? `تم اعتماد الجرد وإنشاء مسودة تسوية رقم ${res.data.adjustDocNumber}`
        : "تم اعتماد الجرد (لا توجد فروق جردية)",
    );
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {canManage && (
        <div className="flex justify-end">
          <Button size="sm" disabled={busy || !defaultWarehouseId} onClick={handleStartCount}>
            <Plus className="size-4" />
            بدء محضر جرد جديد
          </Button>
        </div>
      )}

      {counts.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-12 text-center text-sm">
            لا توجد محاضر جرد مخزني مسجلة بعد.
          </CardContent>
        </Card>
      ) : (
        counts.map((c) => (
          <Card key={c.id}>
            <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CardTitle className="text-base">
                  جرد {c.warehouseName} — {c.date}
                </CardTitle>
                <Badge variant={c.status === "FINALIZED" ? "default" : "secondary"}>
                  {c.status === "FINALIZED" ? "معتمد" : "مفتوح"}
                </Badge>
              </div>
              {canManage && c.status === "OPEN" && (
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => handleSaveLines(c)}>
                    <Save className="size-3.5" />
                    حفظ الكميات
                  </Button>
                  <Button size="sm" disabled={busy} onClick={() => handleFinalize(c.id)}>
                    <CheckCircle2 className="size-3.5" />
                    اعتماد الجرد وإنشاء التسوية
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>الكود</TableHead>
                      <TableHead>الصنف</TableHead>
                      <TableHead>رصيد النظام</TableHead>
                      <TableHead>الجرد الفعلي</TableHead>
                      <TableHead>الفرق</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {c.lines.map((l) => {
                      const counted = drafts[l.id] ?? l.countedQuantity;
                      const diff = counted - l.systemQuantity;
                      return (
                        <TableRow key={l.id}>
                          <TableCell className="font-mono text-xs" dir="ltr">
                            {l.itemCode}
                          </TableCell>
                          <TableCell className="font-medium">{l.itemName}</TableCell>
                          <TableCell className="font-mono text-xs">{l.systemQuantity}</TableCell>
                          <TableCell>
                            {canManage && c.status === "OPEN" ? (
                              <Input
                                type="number"
                                min={0}
                                dir="ltr"
                                className="h-8 w-24"
                                value={counted}
                                onChange={(e) =>
                                  setDrafts((p) => ({ ...p, [l.id]: Number(e.target.value) || 0 }))
                                }
                              />
                            ) : (
                              <span className="font-mono text-xs">{counted}</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant={diff === 0 ? "outline" : "destructive"}>
                              {diff > 0 ? `+${diff}` : diff}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
