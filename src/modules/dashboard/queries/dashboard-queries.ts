import Decimal from "decimal.js";
import { and, eq, inArray, lt, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  budgetLines,
  correspondences,
  fiscalYears,
  items,
  members,
  paymentVouchers,
  receipts,
  stockBalances,
  stockDocuments,
  subscriptions,
  tasks,
} from "@/db/schema";
import type { AuthSession } from "@/lib/auth";

export interface BudgetChartPoint {
  code: string;
  name: string;
  type: string;
  planned: number;
  actual: number;
}

export interface DashboardWidgetsData {
  openFiscalYear: {
    id: string;
    name: string;
    startsAt: string;
    endsAt: string;
  } | null;
  pendingApprovals: {
    show: boolean;
    total: number;
    hint: string;
  };
  myTasks: {
    show: boolean;
    openCount: number;
    overdueCount: number;
  };
  overdueLetters: {
    show: boolean;
    count: number;
  };
  todayReceipts: {
    show: boolean;
    count: number;
    totalAmount: string;
  };
  lowStock: {
    show: boolean;
    count: number;
  };
  expiringMemberships: {
    show: boolean;
    count: number;
  };
  budgetChart: {
    show: boolean;
    fiscalYearName: string | null;
    items: BudgetChartPoint[];
  };
}

function getCairoIsoDate(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * Loads live dashboard metrics strictly filtered by the current user's server-side permissions.
 * Enforces the hard invariant that ADMIN never receives operational/financial figures.
 */
export async function getDashboardWidgetsQuery(
  session: AuthSession,
): Promise<DashboardWidgetsData> {
  const perms = session.permissions;
  const todayIso = getCairoIsoDate(0);
  const in30DaysIso = getCairoIsoDate(30);

  const [openFy] = await db
    .select({
      id: fiscalYears.id,
      name: fiscalYears.name,
      startsAt: fiscalYears.startsAt,
      endsAt: fiscalYears.endsAt,
    })
    .from(fiscalYears)
    .where(eq(fiscalYears.status, "OPEN"))
    .limit(1);

  // 1. Pending Approvals (composed only from modules the user can approve/review)
  const canApproveMembers =
    perms.has("members.member.review") || perms.has("members.member.approve");
  const canApproveFinance =
    perms.has("finance.receipt.post") ||
    perms.has("finance.voucher.review") ||
    perms.has("finance.voucher.approve");
  const canApproveWarehouse = perms.has("warehouse.document.approve");
  const showPendingApprovals =
    canApproveMembers || canApproveFinance || canApproveWarehouse;

  let pendingApprovalsTotal = 0;
  const pendingParts: string[] = [];

  if (canApproveMembers) {
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(members)
      .where(inArray(members.status, ["PENDING", "REVIEWED"]));
    pendingApprovalsTotal += count;
    if (count > 0) pendingParts.push(`عضويات: ${count}`);
  }

  if (canApproveFinance) {
    const [{ count: draftReceiptsCount }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(receipts)
      .where(eq(receipts.status, "DRAFT"));

    const [{ count: pendingVouchersCount }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(paymentVouchers)
      .where(
        inArray(paymentVouchers.status, [
          "SUBMITTED",
          "TREASURER_REVIEWED",
          "DIRECTOR_REVIEWED",
          "APPROVED",
        ]),
      );

    const financePending = draftReceiptsCount + pendingVouchersCount;
    pendingApprovalsTotal += financePending;
    if (financePending > 0) pendingParts.push(`مالية: ${financePending}`);
  }

  if (canApproveWarehouse) {
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(stockDocuments)
      .where(eq(stockDocuments.status, "DRAFT"));
    pendingApprovalsTotal += count;
    if (count > 0) pendingParts.push(`مخازن: ${count}`);
  }

  // 2. My Open & Overdue Tasks
  const showTasks = perms.has("work.task.view");
  let myOpenTasks = 0;
  let myOverdueTasks = 0;
  if (showTasks) {
    const myTaskRows = await db
      .select({ status: tasks.status, dueAt: tasks.dueAt })
      .from(tasks)
      .where(
        and(
          eq(tasks.assigneeId, session.user.id),
          inArray(tasks.status, ["NEW", "IN_PROGRESS"]),
        ),
      );
    myOpenTasks = myTaskRows.length;
    myOverdueTasks = myTaskRows.filter((t) => t.dueAt && t.dueAt < todayIso).length;
  }

  // 3. Overdue Correspondence Letters
  const showOverdueLetters = perms.has("archive.letter.view");
  let overdueLettersCount = 0;
  if (showOverdueLetters) {
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(correspondences)
      .where(
        and(
          lt(correspondences.dueAt, todayIso),
          ne(correspondences.status, "CLOSED"),
          ne(correspondences.status, "CANCELLED"),
          ne(correspondences.status, "SENT"),
        ),
      );
    overdueLettersCount = count;
  }

  // 4. Today's Posted Receipts (Finance)
  const showTodayReceipts = perms.has("finance.receipt.view");
  let todayReceiptsCount = 0;
  let todayReceiptsTotal = "0.00";
  if (showTodayReceipts) {
    const todayRows = await db
      .select({ amount: receipts.amount })
      .from(receipts)
      .where(and(eq(receipts.date, todayIso), eq(receipts.status, "POSTED")));
    todayReceiptsCount = todayRows.length;
    todayReceiptsTotal = todayRows
      .reduce((acc, row) => acc.plus(new Decimal(row.amount)), new Decimal(0))
      .toFixed(2);
  }

  // 5. Low Stock Items (Warehouse)
  const showLowStock = perms.has("warehouse.item.view");
  let lowStockCount = 0;
  if (showLowStock) {
    const itemRows = await db
      .select({
        id: items.id,
        reorderLevel: items.reorderLevel,
        totalQty: sql<number>`coalesce(sum(${stockBalances.quantity}), 0)::int`,
      })
      .from(items)
      .leftJoin(stockBalances, eq(stockBalances.itemId, items.id))
      .where(eq(items.isActive, true))
      .groupBy(items.id, items.reorderLevel);

    lowStockCount = itemRows.filter((row) => row.totalQty <= row.reorderLevel).length;
  }

  // 6. Expiring Memberships within 30 Days
  const showExpiringMemberships = perms.has("members.member.view");
  let expiringMembershipsCount = 0;
  if (showExpiringMemberships) {
    const latestSubs = await db
      .select({
        memberId: subscriptions.memberId,
        maxEndsAt: sql<string>`max(${subscriptions.endsAt})`,
      })
      .from(subscriptions)
      .innerJoin(members, eq(members.id, subscriptions.memberId))
      .where(and(eq(members.status, "ACTIVE"), eq(subscriptions.status, "ACTIVE")))
      .groupBy(subscriptions.memberId);

    expiringMembershipsCount = latestSubs.filter(
      (s) => s.maxEndsAt >= todayIso && s.maxEndsAt <= in30DaysIso,
    ).length;
  }

  // 7. Budget Execution Chart (Planned vs Actual)
  const showBudgetChart = perms.has("finance.budget.view") && Boolean(openFy);
  const budgetItems: BudgetChartPoint[] = [];

  if (showBudgetChart && openFy) {
    const lines = await db
      .select({
        id: budgetLines.id,
        code: budgetLines.code,
        name: budgetLines.name,
        type: budgetLines.type,
        plannedAmount: budgetLines.plannedAmount,
      })
      .from(budgetLines)
      .where(and(eq(budgetLines.fiscalYearId, openFy.id), eq(budgetLines.isActive, true)));

    const postedReceipts = await db
      .select({ budgetLineId: receipts.budgetLineId, amount: receipts.amount })
      .from(receipts)
      .where(
        and(
          eq(receipts.fiscalYearId, openFy.id),
          inArray(receipts.status, ["POSTED", "REVERSED"]),
        ),
      );

    const paidVouchers = await db
      .select({ budgetLineId: paymentVouchers.budgetLineId, amount: paymentVouchers.amount })
      .from(paymentVouchers)
      .where(
        and(
          eq(paymentVouchers.fiscalYearId, openFy.id),
          inArray(paymentVouchers.status, ["PAID", "REVERSED"]),
        ),
      );

    const incomeActualMap = new Map<string, Decimal>();
    for (const r of postedReceipts) {
      const prev = incomeActualMap.get(r.budgetLineId) ?? new Decimal(0);
      incomeActualMap.set(r.budgetLineId, prev.plus(new Decimal(r.amount)));
    }

    const expenseActualMap = new Map<string, Decimal>();
    for (const v of paidVouchers) {
      const prev = expenseActualMap.get(v.budgetLineId) ?? new Decimal(0);
      expenseActualMap.set(v.budgetLineId, prev.plus(new Decimal(v.amount)));
    }

    for (const line of lines) {
      const actualDec =
        line.type === "INCOME"
          ? (incomeActualMap.get(line.id) ?? new Decimal(0))
          : (expenseActualMap.get(line.id) ?? new Decimal(0));
      budgetItems.push({
        code: line.code,
        name: line.name.length > 22 ? `${line.name.slice(0, 22)}…` : line.name,
        type: line.type,
        planned: Number(new Decimal(line.plannedAmount).toFixed(2)),
        actual: Number(actualDec.toFixed(2)),
      });
    }
  }

  return {
    openFiscalYear: openFy ?? null,
    pendingApprovals: {
      show: showPendingApprovals,
      total: pendingApprovalsTotal,
      hint:
        pendingParts.length > 0
          ? pendingParts.join(" • ")
          : "لا توجد معاملات معلّقة حالياً",
    },
    myTasks: {
      show: showTasks,
      openCount: myOpenTasks,
      overdueCount: myOverdueTasks,
    },
    overdueLetters: {
      show: showOverdueLetters,
      count: overdueLettersCount,
    },
    todayReceipts: {
      show: showTodayReceipts,
      count: todayReceiptsCount,
      totalAmount: todayReceiptsTotal,
    },
    lowStock: {
      show: showLowStock,
      count: lowStockCount,
    },
    expiringMemberships: {
      show: showExpiringMemberships,
      count: expiringMembershipsCount,
    },
    budgetChart: {
      show: showBudgetChart && budgetItems.length > 0,
      fiscalYearName: openFy?.name ?? null,
      items: budgetItems,
    },
  };
}
