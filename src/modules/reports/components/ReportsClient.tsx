"use client";

import { useState } from "react";
import { Download, Printer } from "lucide-react";
import { formatEgp } from "@/lib/money";
import { PrintHeader } from "@/components/shared/PrintHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  CorrespondenceReport,
  MembersReport,
  MonthlyFinanceReport,
  StockReport,
  TasksCompletionReport,
} from "@/modules/reports/queries/reports-queries";

interface ReportsClientProps {
  preparedBy: string;
  financeReport: MonthlyFinanceReport | null;
  membersReport: MembersReport | null;
  stockReport: StockReport | null;
  correspondenceReport: CorrespondenceReport | null;
  tasksReport: TasksCompletionReport | null;
}

type ReportTab = "finance" | "members" | "stock" | "correspondence" | "tasks";

const TAB_TITLES: Record<ReportTab, string> = {
  finance: "التقرير المالي الشهري وتنفيذ الميزانية",
  members: "تقرير العضويات والاشتراكات",
  stock: "تقرير المخازن والعهد النشطة",
  correspondence: "تقرير المراسلات والإحالات",
  tasks: "تقرير إنجاز المهام والأداء",
};

const MEMBER_STATUS_AR: Record<string, string> = {
  PENDING: "قيد الانتظار",
  REVIEWED: "تمت المراجعة",
  APPROVED_AWAITING_PAYMENT: "معتمد بانتظار السداد",
  ACTIVE: "نشط",
  EXPIRED: "منتهي الاشتراك",
  SUSPENDED: "موقوف",
  REJECTED: "مرفوض",
};

const TASK_STATUS_AR: Record<string, string> = {
  NEW: "جديدة",
  IN_PROGRESS: "قيد التنفيذ",
  DONE: "منجزة",
  VERIFIED: "معتمدة",
};

const CORRESPONDENCE_STATUS_AR: Record<string, string> = {
  REGISTERED: "مسجّل",
  ANNOTATED: "مؤشّر عليه",
  REFERRED: "محال",
  IN_PROGRESS: "قيد المتابعة",
  CLOSED: "مغلق",
  DRAFT: "مسودة",
  APPROVED: "معتمد",
  SENT: "صادر / مرسل",
  CANCELLED: "ملغي",
};

export function ReportsClient({
  preparedBy,
  financeReport,
  membersReport,
  stockReport,
  correspondenceReport,
  tasksReport,
}: ReportsClientProps) {
  const availableTabs: Array<{ key: ReportTab; label: string }> = [
    ...(financeReport ? [{ key: "finance" as const, label: "المالي والميزانية" }] : []),
    ...(membersReport ? [{ key: "members" as const, label: "العضويات" }] : []),
    ...(stockReport ? [{ key: "stock" as const, label: "المخازن والعهد" }] : []),
    ...(correspondenceReport ? [{ key: "correspondence" as const, label: "المراسلات" }] : []),
    ...(tasksReport ? [{ key: "tasks" as const, label: "إنجاز المهام" }] : []),
  ];

  const [activeTab, setActiveTab] = useState<ReportTab>(
    availableTabs[0]?.key ?? "members",
  );

  if (availableTabs.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          لا توجد تقارير متاحة لصلاحياتك الحالية.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <PrintHeader
        title={TAB_TITLES[activeTab]}
        subtitle="تقرير رسمي صادر من منصة مركز التنمية الشبابية لمدينة أبنوب"
        preparedBy={preparedBy}
      />

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as ReportTab)}
        className="space-y-4"
      >
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <TabsList className="flex-wrap">
            {availableTabs.map((t) => (
              <TabsTrigger key={t.key} value={t.key}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<a href={`/api/reports/export?type=${activeTab}`} />}
            >
              <Download className="me-1.5 size-4" />
              تصدير Excel
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="me-1.5 size-4" />
              طباعة التقرير
            </Button>
          </div>
        </div>

        {/* 1. Finance Report */}
        {financeReport && (
          <TabsContent value="finance" className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>إجمالي الإيرادات ({financeReport.fiscalYearName ?? "—"})</CardDescription>
                  <CardTitle className="text-xl text-green-700 dark:text-green-400">
                    {formatEgp(financeReport.totalIncome)}
                  </CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>إجمالي المصروفات</CardDescription>
                  <CardTitle className="text-xl text-destructive">
                    {formatEgp(financeReport.totalExpense)}
                  </CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>صافي الحركة المالية</CardDescription>
                  <CardTitle className="text-xl">{formatEgp(financeReport.netBalance)}</CardTitle>
                </CardHeader>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>التدفق المالي الشهري</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>الشهر</TableHead>
                      <TableHead>الإيرادات</TableHead>
                      <TableHead>المصروفات</TableHead>
                      <TableHead>الصافي</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {financeReport.monthlyRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center text-muted-foreground">
                          لا توجد حركات مالية مرحلة في السنة المالية الحالية
                        </TableCell>
                      </TableRow>
                    ) : (
                      financeReport.monthlyRows.map((row) => (
                        <TableRow key={row.month}>
                          <TableCell className="font-medium">{row.month}</TableCell>
                          <TableCell>{formatEgp(row.income)}</TableCell>
                          <TableCell>{formatEgp(row.expense)}</TableCell>
                          <TableCell className="font-semibold">{formatEgp(row.net)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>تنفيذ بنود الميزانية (المخطط مقابل الفعلي)</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>الكود</TableHead>
                      <TableHead>البند</TableHead>
                      <TableHead>المخطط</TableHead>
                      <TableHead>الفعلي</TableHead>
                      <TableHead>المتبقي / الفرق</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {financeReport.budgetRows.map((b) => (
                      <TableRow key={b.code}>
                        <TableCell className="font-mono text-xs">{b.code}</TableCell>
                        <TableCell className="font-medium">{b.name}</TableCell>
                        <TableCell>{formatEgp(b.planned)}</TableCell>
                        <TableCell>{formatEgp(b.actual)}</TableCell>
                        <TableCell>{formatEgp(b.variance)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>أرصدة الحسابات والخزينة</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>الحساب</TableHead>
                      <TableHead>النوع</TableHead>
                      <TableHead>الافتتاحي</TableHead>
                      <TableHead>الوارد</TableHead>
                      <TableHead>المنصرف</TableHead>
                      <TableHead>الرصيد الحالي</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {financeReport.accountRows.map((a) => (
                      <TableRow key={a.name}>
                        <TableCell className="font-medium">{a.name}</TableCell>
                        <TableCell>{a.type === "CASH" ? "خزينة نقدية" : "حساب بنكي"}</TableCell>
                        <TableCell>{formatEgp(a.openingBalance)}</TableCell>
                        <TableCell>{formatEgp(a.inflow)}</TableCell>
                        <TableCell>{formatEgp(a.outflow)}</TableCell>
                        <TableCell className="font-bold">{formatEgp(a.currentBalance)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* 2. Members Report */}
        {membersReport && (
          <TabsContent value="members" className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>إجمالي الأعضاء</CardDescription>
                  <CardTitle className="text-2xl">{membersReport.totalMembers}</CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>أعضاء نشطون</CardDescription>
                  <CardTitle className="text-2xl text-green-700 dark:text-green-400">
                    {membersReport.activeCount}
                  </CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>اشتراكات منتهية</CardDescription>
                  <CardTitle className="text-2xl text-destructive">
                    {membersReport.expiredCount}
                  </CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>تنتهي خلال 30 يوماً</CardDescription>
                  <CardTitle className="text-2xl text-amber-600">
                    {membersReport.expiringSoonCount}
                  </CardTitle>
                </CardHeader>
              </Card>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>التوزيع حسب فئة العضوية</CardTitle>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>الفئة</TableHead>
                        <TableHead>العدد</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {membersReport.byCategory.map((c) => (
                        <TableRow key={c.categoryName}>
                          <TableCell>{c.categoryName}</TableCell>
                          <TableCell className="font-semibold">{c.count}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>التوزيع حسب الحالة الفعلية</CardTitle>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>الحالة</TableHead>
                        <TableHead>العدد</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {membersReport.byStatus.map((s) => (
                        <TableRow key={s.status}>
                          <TableCell>{MEMBER_STATUS_AR[s.status] ?? s.status}</TableCell>
                          <TableCell className="font-semibold">{s.count}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>اشتراكات تنتهي خلال 30 يوماً</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>رقم العضوية</TableHead>
                      <TableHead>الاسم</TableHead>
                      <TableHead>الهاتف</TableHead>
                      <TableHead>الفئة</TableHead>
                      <TableHead>تاريخ الانتهاء</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {membersReport.expiringSoonList.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-muted-foreground">
                          لا توجد اشتراكات تنتهي خلال الـ 30 يوماً القادمة
                        </TableCell>
                      </TableRow>
                    ) : (
                      membersReport.expiringSoonList.map((m, idx) => (
                        <TableRow key={`${m.memberNo ?? idx}`}>
                          <TableCell className="font-mono text-xs">{m.memberNo ?? "—"}</TableCell>
                          <TableCell className="font-medium">{m.fullName}</TableCell>
                          <TableCell>{m.phone}</TableCell>
                          <TableCell>{m.categoryName}</TableCell>
                          <TableCell>{m.endsAt}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* 3. Stock Report */}
        {stockReport && (
          <TabsContent value="stock" className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>إجمالي الأصناف النشطة</CardDescription>
                  <CardTitle className="text-2xl">{stockReport.totalItems}</CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>أصناف عند/أقل من حد إعادة الطلب</CardDescription>
                  <CardTitle className="text-2xl text-amber-600">
                    {stockReport.lowStockCount}
                  </CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>العهد النشطة المسلمة</CardDescription>
                  <CardTitle className="text-2xl">{stockReport.activeCustodiesCount}</CardTitle>
                </CardHeader>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>أرصدة الأصناف المخزنية</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>الكود</TableHead>
                      <TableHead>الصنف</TableHead>
                      <TableHead>النوع</TableHead>
                      <TableHead>الرصيد الحالي</TableHead>
                      <TableHead>حد الطلب</TableHead>
                      <TableHead>الحالة</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stockReport.itemRows.map((i) => (
                      <TableRow key={i.code}>
                        <TableCell className="font-mono text-xs">{i.code}</TableCell>
                        <TableCell className="font-medium">{i.name}</TableCell>
                        <TableCell>{i.type === "ASSET" ? "أصل / عهدة" : "مستهلك"}</TableCell>
                        <TableCell>
                          {i.totalQuantity} {i.unit}
                        </TableCell>
                        <TableCell>{i.reorderLevel}</TableCell>
                        <TableCell>
                          <Badge variant={i.isLow ? "destructive" : "secondary"}>
                            {i.isLow ? "منخفض" : "متوفر"}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>سجل العهد النشطة</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>الصنف</TableHead>
                      <TableHead>المخزن</TableHead>
                      <TableHead>المستلم</TableHead>
                      <TableHead>الكمية</TableHead>
                      <TableHead>تاريخ الصرف</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stockReport.custodyRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-muted-foreground">
                          لا توجد عهد نشطة حالياً
                        </TableCell>
                      </TableRow>
                    ) : (
                      stockReport.custodyRows.map((c, idx) => (
                        <TableRow key={idx}>
                          <TableCell className="font-medium">{c.itemName}</TableCell>
                          <TableCell>{c.warehouseName}</TableCell>
                          <TableCell>{c.holderName}</TableCell>
                          <TableCell>{c.quantity}</TableCell>
                          <TableCell>{c.issuedAt}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* 4. Correspondence Report */}
        {correspondenceReport && (
          <TabsContent value="correspondence" className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>إجمالي الخطابات</CardDescription>
                  <CardTitle className="text-2xl">{correspondenceReport.totalLetters}</CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>الوارد / الصادر</CardDescription>
                  <CardTitle className="text-2xl">
                    {correspondenceReport.incomingCount} / {correspondenceReport.outgoingCount}
                  </CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>خطابات متأخرة</CardDescription>
                  <CardTitle className="text-2xl text-destructive">
                    {correspondenceReport.overdueCount}
                  </CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>نسبة إنجاز الإحالات</CardDescription>
                  <CardTitle className="text-2xl text-green-700 dark:text-green-400">
                    {correspondenceReport.referralCompletionRate}%
                  </CardTitle>
                </CardHeader>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>توزيع المراسلات حسب الاتجاه والحالة</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>الاتجاه</TableHead>
                      <TableHead>الحالة</TableHead>
                      <TableHead>العدد</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {correspondenceReport.byStatus.map((s) => (
                      <TableRow key={`${s.direction}-${s.status}`}>
                        <TableCell>{s.direction === "INCOMING" ? "وارد" : "صادر"}</TableCell>
                        <TableCell>{CORRESPONDENCE_STATUS_AR[s.status] ?? s.status}</TableCell>
                        <TableCell className="font-semibold">{s.count}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* 5. Tasks Completion Report */}
        {tasksReport && (
          <TabsContent value="tasks" className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>إجمالي المهام</CardDescription>
                  <CardTitle className="text-2xl">{tasksReport.totalTasks}</CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>مهام معتمدة</CardDescription>
                  <CardTitle className="text-2xl text-green-700 dark:text-green-400">
                    {tasksReport.verifiedCount}
                  </CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>مهام متأخرة</CardDescription>
                  <CardTitle className="text-2xl text-destructive">
                    {tasksReport.overdueCount}
                  </CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>نسبة الإنجاز الكلية</CardDescription>
                  <CardTitle className="text-2xl">{tasksReport.overallCompletionRate}%</CardTitle>
                </CardHeader>
              </Card>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>توزيع المهام حسب الحالة</CardTitle>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>الحالة</TableHead>
                        <TableHead>العدد</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {tasksReport.byStatus.map((s) => (
                        <TableRow key={s.status}>
                          <TableCell>{TASK_STATUS_AR[s.status] ?? s.status}</TableCell>
                          <TableCell className="font-semibold">{s.count}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>معدل الإنجاز حسب المسؤول</CardTitle>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>المسؤول</TableHead>
                        <TableHead>الإجمالي</TableHead>
                        <TableHead>المنجز</TableHead>
                        <TableHead>المتأخر</TableHead>
                        <TableHead>الإنجاز</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {tasksReport.byAssignee.map((a) => (
                        <TableRow key={a.assigneeName}>
                          <TableCell className="font-medium">{a.assigneeName}</TableCell>
                          <TableCell>{a.total}</TableCell>
                          <TableCell>{a.completed}</TableCell>
                          <TableCell>{a.overdue}</TableCell>
                          <TableCell className="font-semibold">{a.completionRate}%</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
