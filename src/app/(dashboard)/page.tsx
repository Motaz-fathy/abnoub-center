import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpLeft,
  BarChart3,
  Boxes,
  CalendarClock,
  CalendarRange,
  CheckSquare,
  ChevronLeft,
  ClipboardCheck,
  ClipboardList,
  FileSearch,
  FolderArchive,
  IdCard,
  MailWarning,
  Plus,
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

const MEMBER_STATUS_AR: Record<string, string> = {
  PENDING: "قيد الانتظار",
  REVIEWED: "تمت المراجعة",
  APPROVED_AWAITING_PAYMENT: "بانتظار السداد",
  ACTIVE: "نشط",
  EXPIRED: "منتهي",
  SUSPENDED: "موقوف",
  REJECTED: "مرفوض",
};

const FINANCE_STATUS_AR: Record<string, string> = {
  DRAFT: "مسودة",
  SUBMITTED: "مقدّم",
  TREASURER_REVIEWED: "مراجعة الصندوق",
  DIRECTOR_REVIEWED: "مراجعة المدير",
  APPROVED: "معتمد",
  POSTED: "مرحّل",
  PAID: "مدفوع",
  REVERSED: "معكوس",
  CANCELLED: "ملغي",
};

const PRIORITY_AR: Record<string, { label: string; variant: "destructive" | "warning" | "secondary" }> = {
  IMMEDIATE: { label: "فوري", variant: "destructive" },
  URGENT: { label: "عاجل", variant: "warning" },
  NORMAL: { label: "عادي", variant: "secondary" },
};

export default async function DashboardHomePage() {
  const session = await requirePageSession();
  const widgets = await getDashboardWidgetsQuery(session);
  const perms = session.permissions;

  const canViewAnyReport =
    perms.has("finance.budget.view") ||
    perms.has("finance.receipt.view") ||
    perms.has("members.member.view") ||
    perms.has("warehouse.item.view") ||
    perms.has("archive.letter.view") ||
    perms.has("work.task.view");

  const quickActions = [
    {
      href: "/members/new",
      label: "طلب عضوية جديد",
      show: perms.has("members.member.create"),
    },
    {
      href: "/archive/new",
      label: "تسجيل خطاب",
      show: perms.has("archive.letter.create"),
    },
    {
      href: "/finance/receipts",
      label: "دفتر الإيصالات",
      show: perms.has("finance.receipt.create"),
    },
  ].filter((a) => a.show);

  const quickLinks = [
    { href: "/members", title: "العضويات والاشتراكات", icon: IdCard, show: perms.has("members.member.view") },
    { href: "/archive", title: "الأرشيف والمراسلات", icon: FolderArchive, show: perms.has("archive.letter.view") },
    {
      href: "/finance",
      title: "الإدارة المالية والميزانية",
      icon: Wallet,
      show: perms.has("finance.receipt.view") || perms.has("finance.voucher.view") || perms.has("finance.budget.view"),
    },
    {
      href: "/warehouse",
      title: "المخازن والعهد",
      icon: Boxes,
      show: perms.has("warehouse.item.view") || perms.has("warehouse.document.view"),
    },
    {
      href: "/work",
      title: "العمل والقرارات",
      icon: ClipboardList,
      show: perms.has("work.task.view") || perms.has("work.meeting.view"),
    },
    { href: "/reports", title: "التقارير والتصدير", icon: BarChart3, show: canViewAnyReport },
    {
      href: "/admin/users",
      title: "إدارة المستخدمين",
      icon: Users,
      show: perms.has("users.account.view") || perms.has("users.account.manage"),
    },
    {
      href: "/admin/roles",
      title: "الأدوار والصلاحيات",
      icon: ShieldCheck,
      show: perms.has("roles.assignment.view") || perms.has("roles.assignment.manage"),
    },
    {
      href: "/admin/delegations",
      title: "تفويضات الاعتماد",
      icon: UserCheck,
      show: perms.has("delegations.approval.view") || perms.has("delegations.approval.manage"),
    },
    {
      href: "/admin/settings",
      title: "إعدادات المركز",
      icon: Settings,
      show: perms.has("settings.system.view") || perms.has("settings.system.manage"),
    },
    {
      href: "/audit",
      title: "سجل التدقيق",
      icon: FileSearch,
      show:
        perms.has("audit.log.view_all") ||
        perms.has("audit.log.view_technical") ||
        perms.has("audit.log.view_department"),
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
      title={`مرحباً، ${session.user.fullName}`}
      description={
        widgets.openFiscalYear
          ? `السنة المالية ${widgets.openFiscalYear.name} (${widgets.openFiscalYear.startsAt} — ${widgets.openFiscalYear.endsAt})`
          : "نظرة تنفيذية مباشرة على عمليات المركز حسب صلاحياتك المعتمدة"
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {widgets.openFiscalYear && (
            <Badge variant="gold" className="h-7 px-2.5 text-xs">
              <CalendarRange className="size-3.5" />
              السنة المالية {widgets.openFiscalYear.name}
            </Badge>
          )}
          {quickActions.slice(0, 2).map((act, i) => (
            <Button
              key={act.href}
              size="sm"
              variant={i === 0 ? "default" : "outline"}
              nativeButton={false}
              render={<Link href={act.href} />}
            >
              <Plus className="size-3.5" />
              {act.label}
            </Button>
          ))}
        </div>
      }
    >
      {/* Executive Operational KPI Grid */}
      {hasLiveWidgets ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {widgets.pendingApprovals.show && (
            <StatCard
              icon={ClipboardCheck}
              label="معاملات بانتظار الاعتماد"
              value={widgets.pendingApprovals.total}
              hint={widgets.pendingApprovals.hint}
              tone={widgets.pendingApprovals.total > 0 ? "amber" : "green"}
            />
          )}

          {widgets.todayReceipts.show && (
            <StatCard
              icon={ReceiptText}
              label="إيصالات اليوم المرحّلة"
              value={formatEgp(widgets.todayReceipts.totalAmount)}
              hint={`عدد الإيصالات اليوم: ${widgets.todayReceipts.count}`}
              tone="green"
            />
          )}

          {widgets.membershipSummary.show && (
            <StatCard
              icon={IdCard}
              label="العضويات المسجّلة"
              value={widgets.membershipSummary.total}
              hint={`نشط: ${widgets.membershipSummary.active} • بانتظار الاعتماد: ${widgets.membershipSummary.pending}`}
              tone="default"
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
              tone={widgets.myTasks.overdueCount > 0 ? "red" : "green"}
            />
          )}

          {widgets.overdueLetters.show && (
            <StatCard
              icon={MailWarning}
              label="مراسلات متأخرة"
              value={widgets.overdueLetters.count}
              hint="خطابات تجاوزت موعد المتابعة"
              tone={widgets.overdueLetters.count > 0 ? "red" : "green"}
            />
          )}

          {widgets.lowStock.show && (
            <StatCard
              icon={AlertTriangle}
              label="نواقص المخزن"
              value={widgets.lowStock.count}
              hint="أصناف وصلت لحد إعادة الطلب"
              tone={widgets.lowStock.count > 0 ? "amber" : "green"}
            />
          )}

          {widgets.expiringMemberships.show && widgets.expiringMemberships.count > 0 && (
            <StatCard
              icon={CalendarClock}
              label="اشتراكات تنتهي خلال 30 يوماً"
              value={widgets.expiringMemberships.count}
              hint="تحتاج متابعة للتجديد"
              tone="amber"
            />
          )}
        </div>
      ) : (
        /* Technical/Admin-only KPI Strip (ADMIN sees zero operational/financial numbers) */
        <div className="grid gap-3 sm:grid-cols-3">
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
            hint="صلاحيات الأدوار والتفويضات السارية"
            tone="green"
          />
        </div>
      )}

      {/* Main Executive Asymmetric Workspace */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Primary Column (8 cols) */}
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-8">
          {widgets.budgetChart.show && (
            <BudgetBarChart
              fiscalYearName={widgets.budgetChart.fiscalYearName}
              data={widgets.budgetChart.items}
            />
          )}

          {widgets.recentTransactions.show && (
            <Card>
              <CardHeader className="flex-row items-center justify-between border-b border-border/70 pb-3">
                <div>
                  <CardTitle>أحدث الحركات المالية</CardTitle>
                  <CardDescription>آخر الإيصالات وأذون الصرف المسجّلة في النظام</CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-xs text-primary"
                  nativeButton={false}
                  render={<Link href="/finance" />}
                >
                  عرض المالية
                  <ChevronLeft className="size-3.5" />
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                {widgets.recentTransactions.items.length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-muted-foreground">
                    لا توجد حركات مالية مسجّلة حتى الآن.
                  </p>
                ) : (
                  <div className="divide-y divide-border/70">
                    {widgets.recentTransactions.items.map((tx) => (
                      <div
                        key={`${tx.kind}-${tx.id}`}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-muted/35"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div
                            className={
                              tx.kind === "RECEIPT"
                                ? "flex size-8 shrink-0 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                : "flex size-8 shrink-0 items-center justify-center rounded-md bg-destructive/10 text-destructive"
                            }
                          >
                            {tx.kind === "RECEIPT" ? (
                              <ArrowDownLeft className="size-4" />
                            ) : (
                              <ArrowUpLeft className="size-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-foreground sm:text-sm">
                              {tx.partyName}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              <span className="font-mono">{tx.number}</span> • {tx.date}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-0.5">
                          <span className="text-xs font-semibold tabular-nums sm:text-sm">
                            {formatEgp(tx.amount)}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {FINANCE_STATUS_AR[tx.status] ?? tx.status}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* If user has neither budget chart nor finance feed (e.g. ADMIN or single-dept), show clean navigation grid here */}
          {!widgets.budgetChart.show && !widgets.recentTransactions.show && (
            <Card>
              <CardHeader className="border-b border-border/70 pb-3">
                <CardTitle>الأقسام المتاحة</CardTitle>
                <CardDescription>
                  تُعرض الأقسام التالية وفق الصلاحيات المعتمدة لحسابك على الخادم
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2.5 pt-4 sm:grid-cols-2">
                {quickLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="group flex items-center justify-between gap-3 rounded-lg border border-border/80 bg-background/50 p-3.5 transition-colors hover:border-primary/35 hover:bg-accent/40"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="flex size-8 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <link.icon className="size-4" />
                      </div>
                      <span className="text-sm font-medium text-foreground">{link.title}</span>
                    </div>
                    <ChevronLeft className="size-4 text-muted-foreground transition-transform group-hover:-translate-x-0.5 group-hover:text-primary" />
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Secondary Rail (4 cols) */}
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-4">
          {/* Pending Administrative Tasks */}
          {widgets.pendingTasksList.show && (
            <Card>
              <CardHeader className="flex-row items-center justify-between border-b border-border/70 pb-3">
                <div>
                  <CardTitle>المهام الإدارية المعلّقة</CardTitle>
                  <CardDescription>أحدث المهام المفتوحة قيد المتابعة</CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-xs text-primary"
                  nativeButton={false}
                  render={<Link href="/work" />}
                >
                  الكل
                  <ChevronLeft className="size-3.5" />
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                {widgets.pendingTasksList.items.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-muted-foreground">
                    لا توجد مهام معلّقة حالياً.
                  </p>
                ) : (
                  <div className="divide-y divide-border/70">
                    {widgets.pendingTasksList.items.map((t) => {
                      const pMeta = PRIORITY_AR[t.priority] ?? PRIORITY_AR.NORMAL;
                      return (
                        <Link
                          key={t.id}
                          href={`/work/tasks/${t.id}`}
                          className="flex items-start justify-between gap-2 px-4 py-2.5 transition-colors hover:bg-muted/35"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="truncate text-xs font-medium text-foreground">
                              {t.title}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {t.assigneeName}
                              {t.dueAt ? ` • الاستحقاق ${t.dueAt}` : ""}
                            </p>
                          </div>
                          <Badge variant={pMeta.variant} className="shrink-0 text-[10px]">
                            {pMeta.label}
                          </Badge>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Recent Member Registrations */}
          {widgets.recentMembers.show && (
            <Card>
              <CardHeader className="flex-row items-center justify-between border-b border-border/70 pb-3">
                <div>
                  <CardTitle>أحدث طلبات العضوية</CardTitle>
                  <CardDescription>آخر الأعضاء المسجّلين بالمركز</CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-xs text-primary"
                  nativeButton={false}
                  render={<Link href="/members" />}
                >
                  الكل
                  <ChevronLeft className="size-3.5" />
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                {widgets.recentMembers.items.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-muted-foreground">
                    لا توجد طلبات عضوية مسجّلة بعد.
                  </p>
                ) : (
                  <div className="divide-y divide-border/70">
                    {widgets.recentMembers.items.map((m) => (
                      <Link
                        key={m.id}
                        href={`/members/${m.id}`}
                        className="flex items-center justify-between gap-2 px-4 py-2.5 transition-colors hover:bg-muted/35"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="truncate text-xs font-medium text-foreground">
                            {m.fullName}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {m.categoryName} • {m.applicationDate}
                          </p>
                        </div>
                        <Badge variant="outline" className="shrink-0 text-[10px]">
                          {MEMBER_STATUS_AR[m.status] ?? m.status}
                        </Badge>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Compact Quick Links Rail (when primary column already shows charts/transactions) */}
          {(widgets.budgetChart.show || widgets.recentTransactions.show) && (
            <Card>
              <CardHeader className="border-b border-border/70 pb-3">
                <CardTitle>الوصول السريع</CardTitle>
                <CardDescription>الأقسام المعتمدة لدورك الحالي</CardDescription>
              </CardHeader>
              <CardContent className="divide-y divide-border/60 p-0">
                {quickLinks.slice(0, 7).map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="group flex items-center justify-between gap-2 px-4 py-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted/40"
                  >
                    <span className="flex items-center gap-2.5">
                      <link.icon className="size-3.5 text-primary" />
                      <span>{link.title}</span>
                    </span>
                    <ChevronLeft className="size-3.5 text-muted-foreground transition-transform group-hover:-translate-x-0.5 group-hover:text-primary" />
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
