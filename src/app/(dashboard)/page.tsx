import Link from "next/link";
import {
  AlertTriangle,
  BarChart3,
  Boxes,
  CalendarClock,
  CalendarRange,
  CheckSquare,
  ClipboardCheck,
  ClipboardList,
  FileSearch,
  FolderArchive,
  IdCard,
  MailWarning,
  ReceiptText,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import { requirePageSession } from "@/lib/page-auth";
import { formatEgp } from "@/lib/money";
import { AppLayout } from "@/components/shared/AppLayout";
import { StatCard } from "@/components/shared/StatCard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDashboardWidgetsQuery } from "@/modules/dashboard/queries/dashboard-queries";
import { BudgetBarChart } from "@/modules/dashboard/components/BudgetBarChart";

export default async function DashboardHomePage() {
  const session = await requirePageSession();
  const widgets = await getDashboardWidgetsQuery(session);

  const canViewAnyReport =
    session.permissions.has("finance.budget.view") ||
    session.permissions.has("finance.receipt.view") ||
    session.permissions.has("members.member.view") ||
    session.permissions.has("warehouse.item.view") ||
    session.permissions.has("archive.letter.view") ||
    session.permissions.has("work.task.view");

  const quickLinks = [
    {
      href: "/members",
      title: "العضويات والاشتراكات",
      description: "تسجيل الأعضاء، المراجعة والاعتماد، المرفقات، الاشتراكات وكارنيه العضوية",
      icon: IdCard,
      show: session.permissions.has("members.member.view"),
    },
    {
      href: "/archive",
      title: "الأرشيف والمراسلات",
      description: "سجل الوارد والصادر، المرفقات متعددة الصفحات، الإحالات، والجهات الخارجية",
      icon: FolderArchive,
      show: session.permissions.has("archive.letter.view"),
    },
    {
      href: "/finance",
      title: "الإدارة المالية والميزانية",
      description: "الإيصالات، أذون الصرف، صندوق الاعتمادات، ميزانية 2026/2027، خطط الأنشطة، واستيراد Excel",
      icon: Wallet,
      show:
        session.permissions.has("finance.receipt.view") ||
        session.permissions.has("finance.voucher.view") ||
        session.permissions.has("finance.budget.view"),
    },
    {
      href: "/warehouse",
      title: "المخازن والعهد",
      description: "دليل الأصناف، الأرصدة الفورية، أذون الإضافة والصرف، العهد، والجرد المخزني",
      icon: Boxes,
      show:
        session.permissions.has("warehouse.item.view") ||
        session.permissions.has("warehouse.document.view"),
    },
    {
      href: "/work",
      title: "العمل والقرارات",
      description: "اجتماعات مجلس الإدارة، القرارات، لوحة وقائمة المهام، والمتابعة",
      icon: ClipboardList,
      show:
        session.permissions.has("work.task.view") ||
        session.permissions.has("work.meeting.view"),
    },
    {
      href: "/reports",
      title: "التقارير والتصدير",
      description: "التقارير الشهرية والختامية للمالية والعضويات والمخازن والمراسلات والمهام مع تصدير Excel",
      icon: BarChart3,
      show: canViewAnyReport,
    },
    {
      href: "/admin/users",
      title: "إدارة المستخدمين",
      description: "إنشاء الحسابات، تعيين الأدوار، وإدارة حالة التفعيل",
      icon: Users,
      show:
        session.permissions.has("users.account.view") ||
        session.permissions.has("users.account.manage"),
    },
    {
      href: "/admin/roles",
      title: "الأدوار والصلاحيات",
      description: "مراجعة مصفوفة الصلاحيات وتعديلها وفق القواعد الرقابية",
      icon: ShieldCheck,
      show:
        session.permissions.has("roles.assignment.view") ||
        session.permissions.has("roles.assignment.manage"),
    },
    {
      href: "/admin/delegations",
      title: "تفويضات الاعتماد",
      description: "منح ومتابعة تفويضات الاعتماد المؤقتة بين التواريخ",
      icon: UserCheck,
      show:
        session.permissions.has("delegations.approval.view") ||
        session.permissions.has("delegations.approval.manage"),
    },
    {
      href: "/admin/settings",
      title: "إعدادات المركز",
      description: "إعدادات الترويسة، الترقيم، السنوات المالية، وحالة النسخ الاحتياطي",
      icon: Settings,
      show:
        session.permissions.has("settings.system.view") ||
        session.permissions.has("settings.system.manage"),
    },
    {
      href: "/audit",
      title: "سجل التدقيق",
      description: "متابعة كافة العمليات المسجلة حسب نطاق صلاحيتك",
      icon: FileSearch,
      show:
        session.permissions.has("audit.log.view_all") ||
        session.permissions.has("audit.log.view_technical") ||
        session.permissions.has("audit.log.view_department"),
    },
  ].filter((l) => l.show);

  const hasLiveWidgets =
    widgets.pendingApprovals.show ||
    widgets.myTasks.show ||
    widgets.overdueLetters.show ||
    widgets.todayReceipts.show ||
    widgets.lowStock.show ||
    widgets.expiringMemberships.show;

  return (
    <AppLayout
      userName={session.user.fullName}
      roleLabel={session.roleNamesAr.join("، ")}
      permissions={Array.from(session.permissions)}
      title="لوحة المتابعة"
    >
      {/* Live Role-Based Operational KPIs */}
      {hasLiveWidgets && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {widgets.pendingApprovals.show && (
            <StatCard
              icon={ClipboardCheck}
              label="معاملات بانتظار الاعتماد"
              value={widgets.pendingApprovals.total}
              hint={widgets.pendingApprovals.hint}
              tone={widgets.pendingApprovals.total > 0 ? "amber" : "green"}
            />
          )}

          {widgets.myTasks.show && (
            <StatCard
              icon={CheckSquare}
              label="مهامي المفتوحة"
              value={widgets.myTasks.openCount}
              hint={
                widgets.myTasks.overdueCount > 0
                  ? `منها ${widgets.myTasks.overdueCount} مهمة متأخرة`
                  : "لا توجد مهام متأخرة"
              }
              tone={widgets.myTasks.overdueCount > 0 ? "red" : "blue"}
            />
          )}

          {widgets.overdueLetters.show && (
            <StatCard
              icon={MailWarning}
              label="مراسلات متأخرة"
              value={widgets.overdueLetters.count}
              hint="خطابات تجاوزت موعد المتابعة ولم تُغلق"
              tone={widgets.overdueLetters.count > 0 ? "red" : "green"}
            />
          )}

          {widgets.todayReceipts.show && (
            <StatCard
              icon={ReceiptText}
              label="إيصالات اليوم المرحلة"
              value={formatEgp(widgets.todayReceipts.totalAmount)}
              hint={`عدد الإيصالات اليوم: ${widgets.todayReceipts.count}`}
              tone="green"
            />
          )}

          {widgets.lowStock.show && (
            <StatCard
              icon={AlertTriangle}
              label="أصناف وصلت لحد إعادة الطلب"
              value={widgets.lowStock.count}
              hint="أصناف مخزنية تحتاج إلى إعادة تزويد"
              tone={widgets.lowStock.count > 0 ? "amber" : "green"}
            />
          )}

          {widgets.expiringMemberships.show && (
            <StatCard
              icon={CalendarClock}
              label="اشتراكات تنتهي خلال 30 يوماً"
              value={widgets.expiringMemberships.count}
              hint="أعضاء نشطون تحتاج اشتراكاتهم للتجديد"
              tone={widgets.expiringMemberships.count > 0 ? "amber" : "blue"}
            />
          )}
        </div>
      )}

      {/* System / Session Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          icon={ShieldCheck}
          label="الأدوار النشطة"
          value={session.roleNamesAr.length}
          hint={session.roleNamesAr.join(" • ")}
        />
        <StatCard
          icon={CalendarRange}
          label="السنة المالية الحالية"
          value={widgets.openFiscalYear ? widgets.openFiscalYear.name : "غير محددة"}
          hint={
            widgets.openFiscalYear
              ? `من ${widgets.openFiscalYear.startsAt} إلى ${widgets.openFiscalYear.endsAt}`
              : undefined
          }
          tone="blue"
        />
        <StatCard
          icon={UserCheck}
          label="الصلاحيات المفعّلة"
          value={session.permissions.size}
          hint="تشمل صلاحيات الأدوار والتفويضات السارية"
          tone="green"
        />
      </div>

      {/* Budget Planned vs Actual Chart (Only for finance.budget.view) */}
      {widgets.budgetChart.show && (
        <BudgetBarChart
          fiscalYearName={widgets.budgetChart.fiscalYearName}
          data={widgets.budgetChart.items}
        />
      )}

      {/* Quick Links */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>مرحباً، {session.user.fullName}</CardTitle>
              <CardDescription>
                الأقسام المتاحة أدناه تعكس صلاحياتك المعتمدة على الخادم فقط
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {session.roleNamesAr.map((r) => (
                <Badge key={r} variant="secondary">
                  {r}
                </Badge>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {quickLinks.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              حسابك مفعّل بنجاح ولكن لم يتم تعيين أقسام تشغيلية له بعد.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {quickLinks.map((link) => (
                <div
                  key={link.href}
                  className="flex flex-col justify-between gap-3 rounded-lg border p-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 font-semibold">
                      <link.icon className="text-primary size-4" />
                      <span>{link.title}</span>
                    </div>
                    <p className="text-muted-foreground text-xs leading-relaxed">
                      {link.description}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    nativeButton={false}
                    render={<Link href={link.href} />}
                  >
                    فتح القسم
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </AppLayout>
  );
}
