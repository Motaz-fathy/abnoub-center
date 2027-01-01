"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatEgp } from "@/lib/money";
import {
  createActivityAction,
  updateActivityStatusAction,
} from "@/modules/finance/actions/finance-actions";
import {
  ACTIVITY_STATUS_LABELS,
  AGE_GROUP_LABELS,
} from "@/modules/finance/components/finance-meta";

interface AllocationLine {
  id: string;
  code: string;
  name: string;
  plannedAmount: string;
  activitiesPlannedTotal: string;
  unallocatedDiff: string;
  isBalanced: boolean;
}

interface ActivityItem {
  id: string;
  budgetLineId: string;
  budgetLineName: string;
  name: string;
  ageGroup: string;
  beneficiariesMale: number;
  beneficiariesFemale: number;
  location: string;
  plannedAmount: string;
  actualSpent: string;
  plannedMonth: number;
  status: string;
}

export function ActivitiesClient({
  allocationLines,
  items,
  canEdit,
}: {
  allocationLines: AllocationLine[];
  items: ActivityItem[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [budgetLineId, setBudgetLineId] = useState(allocationLines[0]?.id ?? "");
  const [name, setName] = useState("");
  const [ageGroup, setAgeGroup] = useState<"VANGUARDS" | "YOUTH" | "FAMILY" | "ALL">("YOUTH");
  const [beneficiariesMale, setBeneficiariesMale] = useState("25");
  const [beneficiariesFemale, setBeneficiariesFemale] = useState("15");
  const [location, setLocation] = useState("مقر المركز");
  const [plannedAmount, setPlannedAmount] = useState("");
  const [plannedMonth, setPlannedMonth] = useState("7");
  const [busy, setBusy] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await createActivityAction({
      budgetLineId,
      name,
      ageGroup,
      beneficiariesMale: Number(beneficiariesMale) || 0,
      beneficiariesFemale: Number(beneficiariesFemale) || 0,
      location,
      plannedAmount,
      plannedMonth: Number(plannedMonth) || 7,
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تمت إضافة النشاط إلى الخطة السنوية");
    setOpen(false);
    setName("");
    setPlannedAmount("");
    router.refresh();
  }

  async function handleStatusChange(
    activityId: string,
    status: "PLANNED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED",
  ) {
    const res = await updateActivityStatusAction({ activityId, status });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم تحديث حالة النشاط");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-sm">
          يجب أن يتطابق مجموع مبالغ خطة الأنشطة لكل بند مع المبلغ المعتمد للبند في الميزانية.
        </p>
        {canEdit && (
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="size-4" />
            إضافة نشاط للخطة
          </Button>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {allocationLines.map((line) => (
          <Card key={line.id}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm">{line.name}</CardTitle>
                <Badge variant={line.isBalanced ? "default" : "secondary"}>
                  {line.isBalanced ? "متطابق 100%" : `متبقي للتوزيع: ${formatEgp(line.unallocatedDiff)}`}
                </Badge>
              </div>
              <CardDescription className="font-mono text-xs">
                الميزانية: {formatEgp(line.plannedAmount)} | الموزّع: {formatEgp(line.activitiesPlannedTotal)}
              </CardDescription>
            </CardHeader>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">جدول الأنشطة السنوية ({items.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {items.length === 0 ? (
            <p className="text-muted-foreground text-sm">لم تُضف أنشطة للخطة السنوية بعد.</p>
          ) : (
            items.map((act) => (
              <div
                key={act.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"
              >
                <div className="space-y-0.5">
                  <div className="font-semibold">{act.name}</div>
                  <div className="text-muted-foreground text-xs">
                    {act.budgetLineName} | {AGE_GROUP_LABELS[act.ageGroup]} | شهر {act.plannedMonth} |{" "}
                    {act.location} | المستفيدون: {act.beneficiariesMale} ذكور / {act.beneficiariesFemale} إناث
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-end text-xs">
                    <div className="font-mono font-bold">مخطط: {formatEgp(act.plannedAmount)}</div>
                    <div className="text-muted-foreground font-mono">
                      فعلي: {formatEgp(act.actualSpent)}
                    </div>
                  </div>
                  {canEdit ? (
                    <Select
                      value={act.status}
                      onValueChange={(v) =>
                        v &&
                        handleStatusChange(
                          act.id,
                          v as "PLANNED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED",
                        )
                      }
                    >
                      <SelectTrigger className="h-8 w-32 text-xs">
                        <SelectValue>{ACTIVITY_STATUS_LABELS[act.status]}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(ACTIVITY_STATUS_LABELS).map(([k, l]) => (
                          <SelectItem key={k} value={k}>
                            {l}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Badge variant="outline">{ACTIVITY_STATUS_LABELS[act.status]}</Badge>
                  )}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>إضافة نشاط إلى الخطة السنوية</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1 sm:col-span-2">
              <Label>بند التوزيع *</Label>
              <Select value={budgetLineId} onValueChange={(v) => setBudgetLineId(v ?? "")}>
                <SelectTrigger>
                  <SelectValue>
                    {allocationLines.find((l) => l.id === budgetLineId)?.name ?? "اختر البند"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {allocationLines.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.code} — {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1 sm:col-span-2">
              <Label htmlFor="act-name">اسم النشاط *</Label>
              <Input id="act-name" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="grid gap-1">
              <Label>المرحلة العمرية</Label>
              <Select value={ageGroup} onValueChange={(v) => setAgeGroup((v as typeof ageGroup) ?? "ALL")}>
                <SelectTrigger>
                  <SelectValue>{AGE_GROUP_LABELS[ageGroup]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(AGE_GROUP_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1">
              <Label htmlFor="act-month">شهر التنفيذ (1–12) *</Label>
              <Input
                id="act-month"
                type="number"
                min={1}
                max={12}
                value={plannedMonth}
                onChange={(e) => setPlannedMonth(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="act-male">المستفيدون (ذكور)</Label>
              <Input
                id="act-male"
                type="number"
                min={0}
                value={beneficiariesMale}
                onChange={(e) => setBeneficiariesMale(e.target.value)}
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="act-female">المستفيدات (إناث)</Label>
              <Input
                id="act-female"
                type="number"
                min={0}
                value={beneficiariesFemale}
                onChange={(e) => setBeneficiariesFemale(e.target.value)}
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="act-amt">المبلغ المخطط (ج.م) *</Label>
              <Input
                id="act-amt"
                dir="ltr"
                value={plannedAmount}
                onChange={(e) => setPlannedAmount(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="act-loc">مكان التنفيذ *</Label>
              <Input id="act-loc" value={location} onChange={(e) => setLocation(e.target.value)} required />
            </div>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={busy}>
                حفظ النشاط
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
