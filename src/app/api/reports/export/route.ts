import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { db } from "@/db";
import { getCurrentSession, getRequestMeta } from "@/lib/auth";
import { writeAuditLog, type AuditScope } from "@/lib/audit";
import {
  getCorrespondenceReportQuery,
  getMembersReportQuery,
  getMonthlyFinanceReportQuery,
  getStockReportQuery,
  getTasksCompletionReportQuery,
} from "@/modules/reports/queries/reports-queries";

type ReportType = "finance" | "members" | "stock" | "correspondence" | "tasks";

const REPORT_CONFIG: Record<
  ReportType,
  {
    requiredAnyPermissions: string[];
    scope: AuditScope;
    filePrefix: string;
  }
> = {
  finance: {
    requiredAnyPermissions: ["finance.budget.view", "finance.receipt.view"],
    scope: "FINANCE",
    filePrefix: "finance-report",
  },
  members: {
    requiredAnyPermissions: ["members.member.view"],
    scope: "MEMBERS",
    filePrefix: "members-report",
  },
  stock: {
    requiredAnyPermissions: ["warehouse.item.view"],
    scope: "WAREHOUSE",
    filePrefix: "stock-report",
  },
  correspondence: {
    requiredAnyPermissions: ["archive.letter.view"],
    scope: "ARCHIVE",
    filePrefix: "correspondence-report",
  },
  tasks: {
    requiredAnyPermissions: ["work.task.view"],
    scope: "WORK",
    filePrefix: "tasks-report",
  },
};

export async function GET(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 });
  }
  if (session.user.mustChangePassword) {
    return NextResponse.json(
      { error: "يجب تغيير كلمة المرور أولاً قبل تصدير التقارير" },
      { status: 403 },
    );
  }

  const rawType = request.nextUrl.searchParams.get("type") as ReportType | null;
  if (!rawType || !(rawType in REPORT_CONFIG)) {
    return NextResponse.json({ error: "نوع التقرير غير صالح" }, { status: 400 });
  }

  const config = REPORT_CONFIG[rawType];
  const allowed = config.requiredAnyPermissions.some((p) => session.permissions.has(p));
  if (!allowed) {
    return NextResponse.json(
      { error: "ليس لديك صلاحية تصدير هذا التقرير" },
      { status: 403 },
    );
  }

  const wb = XLSX.utils.book_new();

  if (rawType === "finance") {
    const report = await getMonthlyFinanceReportQuery();
    const monthlySheet = XLSX.utils.json_to_sheet(
      report.monthlyRows.map((r) => ({
        "الشهر": r.month,
        "الإيرادات (ج.م)": r.income,
        "المصروفات (ج.م)": r.expense,
        "الصافي (ج.م)": r.net,
      })),
    );
    XLSX.utils.book_append_sheet(wb, monthlySheet, "الملخص الشهري");

    const budgetSheet = XLSX.utils.json_to_sheet(
      report.budgetRows.map((b) => ({
        "الكود": b.code,
        "البند": b.name,
        "النوع": b.type,
        "المخطط (ج.م)": b.planned,
        "الفعلي (ج.م)": b.actual,
        "الفرق (ج.م)": b.variance,
      })),
    );
    XLSX.utils.book_append_sheet(wb, budgetSheet, "الميزانية");

    const accountsSheet = XLSX.utils.json_to_sheet(
      report.accountRows.map((a) => ({
        "الحساب": a.name,
        "النوع": a.type,
        "الرصيد الافتتاحي": a.openingBalance,
        "الوارد": a.inflow,
        "المنصرف": a.outflow,
        "الرصيد الحالي": a.currentBalance,
      })),
    );
    XLSX.utils.book_append_sheet(wb, accountsSheet, "الحسابات");
  } else if (rawType === "members") {
    const report = await getMembersReportQuery();
    const catSheet = XLSX.utils.json_to_sheet(
      report.byCategory.map((c) => ({
        "الفئة": c.categoryName,
        "العدد": c.count,
      })),
    );
    XLSX.utils.book_append_sheet(wb, catSheet, "حسب الفئة");

    const statusSheet = XLSX.utils.json_to_sheet(
      report.byStatus.map((s) => ({
        "الحالة": s.status,
        "العدد": s.count,
      })),
    );
    XLSX.utils.book_append_sheet(wb, statusSheet, "حسب الحالة");

    const expSheet = XLSX.utils.json_to_sheet(
      report.expiringSoonList.map((m) => ({
        "رقم العضوية": m.memberNo ?? "—",
        "الاسم": m.fullName,
        "الهاتف": m.phone,
        "الفئة": m.categoryName,
        "تاريخ الانتهاء": m.endsAt,
      })),
    );
    XLSX.utils.book_append_sheet(wb, expSheet, "تنتهي خلال 30 يوماً");
  } else if (rawType === "stock") {
    const report = await getStockReportQuery();
    const itemsSheet = XLSX.utils.json_to_sheet(
      report.itemRows.map((i) => ({
        "الكود": i.code,
        "الصنف": i.name,
        "الوحدة": i.unit,
        "النوع": i.type,
        "الرصيد الحالي": i.totalQuantity,
        "حد إعادة الطلب": i.reorderLevel,
        "حالة الرصيد": i.isLow ? "منخفض" : "جيد",
      })),
    );
    XLSX.utils.book_append_sheet(wb, itemsSheet, "الأرصدة");

    const custodySheet = XLSX.utils.json_to_sheet(
      report.custodyRows.map((c) => ({
        "الصنف": c.itemName,
        "المخزن": c.warehouseName,
        "المستلم": c.holderName,
        "الكمية": c.quantity,
        "تاريخ الصرف": c.issuedAt,
      })),
    );
    XLSX.utils.book_append_sheet(wb, custodySheet, "العهد النشطة");
  } else if (rawType === "correspondence") {
    const report = await getCorrespondenceReportQuery();
    const summarySheet = XLSX.utils.json_to_sheet([
      {
        "إجمالي الخطابات": report.totalLetters,
        "الوارد": report.incomingCount,
        "الصادر": report.outgoingCount,
        "المتأخر": report.overdueCount,
        "إجمالي الإحالات": report.totalReferrals,
        "الإحالات المنجزة": report.completedReferrals,
        "نسبة إنجاز الإحالات (%)": report.referralCompletionRate,
      },
    ]);
    XLSX.utils.book_append_sheet(wb, summarySheet, "الملخص");

    const statusSheet = XLSX.utils.json_to_sheet(
      report.byStatus.map((s) => ({
        "الاتجاه": s.direction === "INCOMING" ? "وارد" : "صادر",
        "الحالة": s.status,
        "العدد": s.count,
      })),
    );
    XLSX.utils.book_append_sheet(wb, statusSheet, "التفصيل بالحالة");
  } else if (rawType === "tasks") {
    const report = await getTasksCompletionReportQuery();
    const assigneeSheet = XLSX.utils.json_to_sheet(
      report.byAssignee.map((a) => ({
        "المسؤول": a.assigneeName,
        "إجمالي المهام": a.total,
        "المنجز": a.completed,
        "المتأخر": a.overdue,
        "نسبة الإنجاز (%)": a.completionRate,
      })),
    );
    XLSX.utils.book_append_sheet(wb, assigneeSheet, "حسب المسؤول");
  }

  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  const { ip } = await getRequestMeta();

  await db.transaction(async (tx) => {
    await writeAuditLog(tx, {
      userId: session.user.id,
      action: "REPORT_EXPORTED",
      entityType: "Report",
      entityId: rawType,
      scope: config.scope,
      after: { reportType: rawType, format: "xlsx" },
      ip,
    });
  });

  const today = new Date().toISOString().slice(0, 10);
  const fileName = `${config.filePrefix}-${today}.xlsx`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
