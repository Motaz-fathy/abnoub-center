"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Decimal from "decimal.js";
import { toast } from "sonner";
import { Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatEgp } from "@/lib/money";
import {
  closeFiscalYearAction,
  updateWorkbookMappingAction,
} from "@/modules/finance/actions/finance-actions";

interface BudgetLineItem {
  id: string;
  code: string;
  name: string;
  type: string;
  sharePercent: string | null;
  extraPercent: string | null;
  plannedAmount: string;
  actualAmount: string;
  remainingAmount: string;
  extraAmount: string;
  executionPercent: number;
  isOverrun: boolean;
}

interface MappingItem {
  id: string;
  direction: string;
  categoryName: string;
  budgetLineId: string;
  budgetLineName: string;
  budgetLineCode: string;
}

export function BudgetClient({
  fiscalYear,
  lines,
  mappings,
  canCloseYear,
}: {
  fiscalYear: { id: string; name: string; startsAt: string; endsAt: string; status: string };
  lines: BudgetLineItem[];
  mappings: MappingItem[];
  canCloseYear: boolean;
}) {
  const router = useRouter();
  const [closing, setClosing] = useState(false);

  const revenueLines = lines.filter((l) => l.type === "INCOME");
  const deductionLines = lines.filter((l) => l.type === "DEDUCTION");
  const allocationLines = lines.filter((l) => l.type === "EXPENSE");

  const sumPlanned = (arr: BudgetLineItem[]) =>
    arr.reduce((acc, l) => acc.plus(new Decimal(l.plannedAmount)), new Decimal(0)).toFixed(2);
  const sumActual = (arr: BudgetLineItem[]) =>
    arr.reduce((acc, l) => acc.plus(new Decimal(l.actualAmount)), new Decimal(0)).toFixed(2);

  async function handleCloseYear() {
    if (!confirm(`هل أنت متأكد من إقفال السنة المالية ${fiscalYear.name}؟ لن تقبل السنة أي قيود بعد الإقفال.`)) {
      return;
    }
    setClosing(true);
    const res = await closeFiscalYearAction({ fiscalYearId: fiscalYear.id, createNextYear: true });
    setClosing(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم إقفال السنة المالية وفتح السنة التالية بنجاح");
    router.refresh();
  }

  async function handleMappingChange(mappingId: string, budgetLineId: string) {
    const res = await updateWorkbookMappingAction({ mappingId, budgetLineId });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم تحديث ربط البند بنجاح");
    router.refresh();
  }

  function renderSection(title: string, subtitle: string, sectionLines: BudgetLineItem[]) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{title}</CardTitle>
          <CardDescription>{subtitle}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>الكود</TableHead>
                  <TableHead>البند</TableHead>
                  <TableHead>النسبة</TableHead>
                  <TableHead>المخطط</TableHead>
                  <TableHead>الفعلي</TableHead>
                  <TableHead>المتبقي</TableHead>
                  <TableHead>التنفيذ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sectionLines.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="font-mono text-xs" dir="ltr">
                      {l.code}
                    </TableCell>
                    <TableCell className="font-medium">
                      <div>{l.name}</div>
                      {l.extraPercent && (
                        <div className="text-muted-foreground text-xs">
                          إضافي {l.extraPercent}% ({formatEgp(l.extraAmount)}) عند الاستحقاق
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">
                      {l.sharePercent ? `${l.sharePercent}%` : "—"}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{formatEgp(l.plannedAmount)}</TableCell>
                    <TableCell className="font-mono text-xs font-semibold">
                      {formatEgp(l.actualAmount)}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {formatEgp(l.remainingAmount)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={l.isOverrun ? "destructive" : "outline"}>
                        {l.executionPercent}%{l.isOverrun ? " (تجاوز)" : ""}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow className="bg-muted/50 font-bold">
                  <TableCell colSpan={3}>الإجمالي</TableCell>
                  <TableCell className="font-mono text-xs">{formatEgp(sumPlanned(sectionLines))}</TableCell>
                  <TableCell className="font-mono text-xs">{formatEgp(sumActual(sectionLines))}</TableCell>
                  <TableCell colSpan={2} />
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold">ميزانية السنة المالية {fiscalYear.name}</h2>
            <Badge variant={fiscalYear.status === "OPEN" ? "default" : "secondary"}>
              {fiscalYear.status === "OPEN" ? "مفتوحة" : "مغلقة"}
            </Badge>
          </div>
          <p className="text-muted-foreground text-xs">
            من {fiscalYear.startsAt} إلى {fiscalYear.endsAt}
          </p>
        </div>
        {canCloseYear && fiscalYear.status === "OPEN" && (
          <Button variant="destructive" size="sm" disabled={closing} onClick={handleCloseYear}>
            <Lock className="size-4" />
            {closing ? "جاري الإقفال..." : "إقفال السنة المالية"}
          </Button>
        )}
      </div>

      {renderSection(
        "أولاً: بنود الإيرادات المخططة (4 بنود)",
        "إجمالي الإيرادات المستهدفة للسنة المالية",
        revenueLines,
      )}
      {renderSection(
        "ثانياً: الاستقطاعات الأولية (مستحقات الوزارة والصيانة)",
        "تُخصم قبل توزيع صافي الإيراد على الأنشطة",
        deductionLines,
      )}
      {renderSection(
        "ثالثاً: توزيع صافي الميزانية على الأنشطة والمصروفات الإدارية (100%)",
        "يتم تحذير رئيس المجلس عند تجاوز أي بند",
        allocationLines,
      )}

      {/* Workbook 14 Revenue & 13 Expense Category Mappings (§14.6) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">ربط فئات ملف Excel ببنود الميزانية</CardTitle>
          <CardDescription>
            يُستخدم هذا الربط تلقائياً عند استيراد كشوف الإيرادات اليومية والمصروفات الشهرية
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 lg:grid-cols-2">
          {(["REVENUE", "EXPENSE"] as const).map((dir) => {
            const dirMappings = mappings.filter((m) => m.direction === dir);
            const targetLines = dir === "REVENUE" ? revenueLines : [...deductionLines, ...allocationLines];
            return (
              <div key={dir} className="space-y-2 rounded-lg border p-3">
                <div className="text-primary text-xs font-bold">
                  {dir === "REVENUE" ? "فئات الإيرادات (14 فئة)" : "فئات المصروفات (13 فئة)"}
                </div>
                {dirMappings.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium">{m.categoryName}</span>
                    {canCloseYear ? (
                      <Select
                        value={m.budgetLineId}
                        onValueChange={(v) => v && handleMappingChange(m.id, v)}
                      >
                        <SelectTrigger className="h-7 w-48 text-xs">
                          <SelectValue>{m.budgetLineName}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {targetLines.map((tl) => (
                            <SelectItem key={tl.id} value={tl.id}>
                              {tl.code} — {tl.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Badge variant="outline">{m.budgetLineName}</Badge>
                    )}
                  </div>
                ))}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
