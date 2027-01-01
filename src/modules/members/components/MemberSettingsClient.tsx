"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  toggleDocumentRequirementAction,
  updateMembershipCategoryAction,
} from "@/modules/members/actions/member-actions";

interface CategoryItem {
  id: string;
  key: string;
  nameAr: string;
  fee: string;
  durationMonths: number;
  minAge: number;
  maxAge: number | null;
}

interface DocReqItem {
  id: string;
  categoryKey: string;
  documentKind: string;
  nameAr: string;
  required: boolean;
}

export function MemberSettingsClient({
  categories,
  requirements,
}: {
  categories: CategoryItem[];
  requirements: DocReqItem[];
}) {
  const router = useRouter();
  const [catDrafts, setCatDrafts] = useState<Record<string, CategoryItem>>(() =>
    Object.fromEntries(categories.map((c) => [c.id, c])),
  );

  async function handleSaveCategory(id: string) {
    const c = catDrafts[id];
    const res = await updateMembershipCategoryAction({
      id: c.id,
      nameAr: c.nameAr,
      fee: c.fee,
      durationMonths: Number(c.durationMonths),
      minAge: Number(c.minAge),
      maxAge: c.maxAge === null || String(c.maxAge) === "" ? null : Number(c.maxAge),
    });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم حفظ إعدادات فئة العضوية");
    router.refresh();
  }

  async function handleToggleDoc(id: string, required: boolean) {
    const res = await toggleDocumentRequirementAction({ id, required });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم تحديث متطلب المرفق");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">فئات العضوية والرسوم وشروط السن</CardTitle>
          <CardDescription>
            جميع الرسوم والمدد والسن قابلة للتعديل كإعدادات دون تغيير في الكود
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {categories.map((cat) => {
            const d = catDrafts[cat.id];
            return (
              <div key={cat.id} className="grid gap-3 rounded-lg border p-4 sm:grid-cols-5">
                <div className="grid gap-1">
                  <Label className="text-xs">اسم الفئة</Label>
                  <Input
                    value={d.nameAr}
                    onChange={(e) =>
                      setCatDrafts((p) => ({ ...p, [cat.id]: { ...d, nameAr: e.target.value } }))
                    }
                  />
                </div>
                <div className="grid gap-1">
                  <Label className="text-xs">الرسم (ج.م)</Label>
                  <Input
                    dir="ltr"
                    value={d.fee}
                    onChange={(e) =>
                      setCatDrafts((p) => ({ ...p, [cat.id]: { ...d, fee: e.target.value } }))
                    }
                  />
                </div>
                <div className="grid gap-1">
                  <Label className="text-xs">المدة (أشهر)</Label>
                  <Input
                    dir="ltr"
                    type="number"
                    value={d.durationMonths}
                    onChange={(e) =>
                      setCatDrafts((p) => ({
                        ...p,
                        [cat.id]: { ...d, durationMonths: Number(e.target.value) },
                      }))
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="grid gap-1">
                    <Label className="text-xs">أدنى سن</Label>
                    <Input
                      dir="ltr"
                      type="number"
                      value={d.minAge}
                      onChange={(e) =>
                        setCatDrafts((p) => ({
                          ...p,
                          [cat.id]: { ...d, minAge: Number(e.target.value) },
                        }))
                      }
                    />
                  </div>
                  <div className="grid gap-1">
                    <Label className="text-xs">أقصى سن</Label>
                    <Input
                      dir="ltr"
                      type="number"
                      value={d.maxAge ?? ""}
                      placeholder="مفتوح"
                      onChange={(e) =>
                        setCatDrafts((p) => ({
                          ...p,
                          [cat.id]: {
                            ...d,
                            maxAge: e.target.value === "" ? null : Number(e.target.value),
                          },
                        }))
                      }
                    />
                  </div>
                </div>
                <div className="flex items-end">
                  <Button size="sm" className="w-full" onClick={() => handleSaveCategory(cat.id)}>
                    <Save className="size-4" />
                    حفظ
                  </Button>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">متطلبات المرفقات لكل نوع عضوية</CardTitle>
          <CardDescription>
            يُمنع اعتماد أي طلب عضوية ما لم تُرفع كافة المرفقات المحددة كإلزامية
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {["WORKING", "AFFILIATE"].map((catKey) => (
            <div key={catKey} className="space-y-2 rounded-lg border p-4">
              <div className="text-primary text-sm font-bold">
                {catKey === "WORKING" ? "عضوية عاملة (WORKING)" : "عضوية منتسبة (AFFILIATE)"}
              </div>
              {requirements
                .filter((r) => r.categoryKey === catKey)
                .map((req) => (
                  <label key={req.id} className="flex items-center justify-between gap-2 text-sm">
                    <span>{req.nameAr}</span>
                    <div className="flex items-center gap-2">
                      <Checkbox
                        checked={req.required}
                        onCheckedChange={(v) => handleToggleDoc(req.id, Boolean(v))}
                      />
                      <span className="text-muted-foreground text-xs">
                        {req.required ? "إلزامي" : "اختياري"}
                      </span>
                    </div>
                  </label>
                ))}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
