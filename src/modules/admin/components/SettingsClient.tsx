"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Save } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { updateSettingAction } from "@/modules/admin/actions/admin-actions";

interface SettingItem {
  id: string;
  key: string;
  value: unknown;
  descriptionAr: string | null;
}

interface FiscalYearItem {
  id: string;
  name: string;
  startsAt: string;
  endsAt: string;
  status: string;
}

export function SettingsClient({
  settings,
  fiscalYears,
  canManage,
}: {
  settings: SettingItem[];
  fiscalYears: FiscalYearItem[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [drafts, setDrafts] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const s of settings) {
      map[s.key] = typeof s.value === "string" ? s.value : JSON.stringify(s.value);
    }
    return map;
  });

  async function handleSave(key: string) {
    const res = await updateSettingAction({ key, value: drafts[key] ?? "" });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم حفظ الإعداد");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">السنوات المالية</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {fiscalYears.map((fy) => (
            <div key={fy.id} className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <div className="font-semibold">{fy.name}</div>
                <div className="text-muted-foreground text-xs">
                  {fy.startsAt} — {fy.endsAt}
                </div>
              </div>
              <Badge variant={fy.status === "OPEN" ? "default" : "secondary"}>
                {fy.status === "OPEN" ? "مفتوحة" : "مغلقة"}
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">إعدادات النظام</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {settings.map((s) => (
            <div
              key={s.id}
              className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-0.5">
                <div className="text-sm font-medium">{s.descriptionAr ?? s.key}</div>
                <div className="text-muted-foreground text-xs" dir="ltr">
                  {s.key}
                </div>
              </div>
              <div className="flex items-center gap-2 sm:w-80">
                <Input
                  value={drafts[s.key] ?? ""}
                  onChange={(e) => setDrafts((p) => ({ ...p, [s.key]: e.target.value }))}
                  disabled={!canManage}
                />
                {canManage && (
                  <Button size="sm" variant="outline" onClick={() => handleSave(s.key)}>
                    <Save className="size-4" />
                    حفظ
                  </Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
