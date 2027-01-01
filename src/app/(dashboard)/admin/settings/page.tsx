import { HardDrive, ShieldCheck } from "lucide-react";
import { requirePageSession } from "@/lib/page-auth";
import { formatCairoDateTime } from "@/lib/dates";
import { getBackupStatusSummary } from "@/lib/backup-status";
import { AppLayout } from "@/components/shared/AppLayout";
import { listSettingsAndFiscalYearsQuery } from "@/modules/admin/queries/admin-queries";
import { SettingsClient } from "@/modules/admin/components/SettingsClient";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function formatFileSize(bytes: number | null): string {
  if (bytes === null) return "—";
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} كيلوبايت`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} ميجابايت`;
}

export default async function SettingsPage() {
  const session = await requirePageSession(["settings.system.view", "settings.system.manage"]);
  const data = await listSettingsAndFiscalYearsQuery();
  const canManageBackup = session.permissions.has("backup.system.manage");
  const backupStatus = canManageBackup ? getBackupStatusSummary() : null;

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="إعدادات النظام"
    >
      <SettingsClient
        settings={data.settings}
        fiscalYears={data.fiscalYears}
        canManage={session.permissions.has("settings.system.manage")}
      />

      {backupStatus && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrive className="text-primary size-5" />
                <div>
                  <CardTitle>
                    {backupStatus.mode === "managed"
                      ? "حالة النسخ الاحتياطي السحابي المُدار"
                      : "حالة النسخ الاحتياطي المشفر"}
                  </CardTitle>
                  <CardDescription>
                    {backupStatus.mode === "managed"
                      ? backupStatus.summaryAr ??
                        "النسخ الاحتياطي التلقائي مُدار عبر البنية السحابية لقاعدة البيانات والتخزين"
                      : "متابعة النسخ اليومية والشهرية لقاعدة البيانات والمرفقات (AES-256-CBC)"}
                  </CardDescription>
                </div>
              </div>
              <Badge
                variant={
                  backupStatus.status === "HEALTHY"
                    ? "default"
                    : backupStatus.status === "WARNING"
                      ? "secondary"
                      : "destructive"
                }
              >
                {backupStatus.mode === "managed"
                  ? "مُدار سحابياً"
                  : backupStatus.status === "HEALTHY"
                    ? "سليم ومحدّث"
                    : backupStatus.status === "WARNING"
                      ? "متأخر عن 36 ساعة"
                      : "لا توجد نسخ احتياطية بعد"}
              </Badge>
            </div>
          </CardHeader>
          {backupStatus.mode === "managed" ? (
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border p-3">
                <p className="text-muted-foreground text-xs">وضع التشغيل</p>
                <p className="mt-1 text-sm font-semibold">استضافة سحابية مُدارة</p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-muted-foreground text-xs">قاعدة البيانات</p>
                <p className="mt-1 text-sm font-semibold">
                  نسخ احتياطي تلقائي عبر مزود PostgreSQL السحابي
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-muted-foreground text-xs">المرفقات والملفات</p>
                <p className="mt-1 text-sm font-semibold">
                  محفوظة في التخزين السحابي الدائم
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-muted-foreground text-xs">التأمين والتشفير</p>
                <p className="mt-1 text-sm font-semibold">{backupStatus.backupDir}</p>
                <div className="text-muted-foreground mt-1 flex items-center gap-1 text-[11px]">
                  <ShieldCheck className="size-3.5 text-green-600" />
                  <span>تشفير سحابي تلقائي ومراقبة نشطة</span>
                </div>
              </div>
            </CardContent>
          ) : (
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border p-3">
                <p className="text-muted-foreground text-xs">آخر نسخة احتياطية</p>
                <p className="mt-1 text-sm font-semibold">
                  {backupStatus.latestTimestamp
                    ? formatCairoDateTime(backupStatus.latestTimestamp)
                    : "لم تُنشأ نسخة بعد"}
                </p>
                {backupStatus.latestFileName && (
                  <p className="text-muted-foreground mt-0.5 truncate font-mono text-[11px]">
                    {backupStatus.latestFileName}
                  </p>
                )}
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-muted-foreground text-xs">حجم آخر نسخة</p>
                <p className="mt-1 text-sm font-semibold">
                  {formatFileSize(backupStatus.latestSizeBytes)}
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-muted-foreground text-xs">النسخ اليومية / الشهرية</p>
                <p className="mt-1 text-sm font-semibold">
                  {backupStatus.dailyCount} يومية • {backupStatus.monthlyCount} شهرية
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-muted-foreground text-xs">مسار التخزين</p>
                <p className="mt-1 truncate font-mono text-xs font-medium" dir="ltr">
                  {backupStatus.backupDir}
                </p>
                <div className="text-muted-foreground mt-1 flex items-center gap-1 text-[11px]">
                  <ShieldCheck className="size-3.5 text-green-600" />
                  <span>تشفير محلي عبر OpenSSL</span>
                </div>
              </div>
            </CardContent>
          )}
        </Card>
      )}
    </AppLayout>
  );
}
