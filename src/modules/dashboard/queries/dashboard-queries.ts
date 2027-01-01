import Decimal from "decimal.js";
import { and, desc, eq, inArray, lt, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  budgetLines,
  correspondences,
  fiscalYears,
  items,
  members,
  membershipCategories,
  paymentVouchers,
  receipts,
  stockBalances,
  stockDocuments,
  subscriptions,
  tasks,
  users,
} from "@/db/schema";
import type { AuthSession } from "@/lib/auth";

export interface BudgetChartPoint {
  code: string;
  name: string;
  type: string;
  planned: number;
  actual: number;
}

export interface RecentTransactionItem {
  id: string;
  kind: "RECEIPT" | "VOUCHER";
  number: string;
  partyName: string;
  amount: string;
  date: string;
  status: string;
}

export interface RecentMemberItem {
  id: string;
  fullName: string;
  applicationNo: string;
  categoryName: string;
  status: string;
  applicationDate: string;
}

export interface PendingTaskItem {
  id: string;
  title: string;
  priority: string;
  status: string;
  dueAt: string | null;
  assigneeName: string;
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
  membershipSummary: {
    show: boolean;
    total: number;
    active: number;
    pending: number;
  };
  budgetChart: {
    show: boolean;
    fiscalYearName: string | null;
    items: BudgetChartPoint[];
  };
  recentTransactions: {
    show: boolean;
    items: RecentTransactionItem[];
  };
  recentMembers: {
    show: boolean;
    items: RecentMemberItem[];
  };
  pendingTasksList: {
    show: boolean;
    items: PendingTaskItem[];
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
 * Loads live dashboard metrics & feeds strictly filtered by server-side permissions.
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

  // 1. Pending Approvals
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

  // 2. Tasks & Pending Tasks Feed
  const showTasks = perms.has("work.task.view");
  let myOpenTasks = 0;
  let myOverdueTasks = 0;
  let pendingTasksList: PendingTaskItem[] = [];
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
    myOverdueTasks = myTaskRows.filter(
      (t) => t.dueAt && t.dueAt < todayIso,
    ).length;

    pendingTasksList = await db
      .select({
        id: tasks.id,
        title: tasks.title,
        priority: tasks.priority,
        status: tasks.status,
        dueAt: tasks.dueAt,
        assigneeName: users.fullName,
      })
      .from(tasks)
      .innerJoin(users, eq(users.id, tasks.assigneeId))
      .where(inArray(tasks.status, ["NEW", "IN_PROGRESS"]))
      .orderBy(desc(tasks.createdAt))
      .limit(5);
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

  // 4. Today's Posted Receipts + Recent Financial Transactions
  const showTodayReceipts = perms.has("finance.receipt.view");
  const showRecentTransactions =
    perms.has("finance.receipt.view") || perms.has("finance.voucher.view");
  let todayReceiptsCount = 0;
  let todayReceiptsTotal = "0.00";
  const recentTransactions: RecentTransactionItem[] = [];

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

  if (showRecentTransactions) {
    const [latestReceipts, latestVouchers] = await Promise.all([
      perms.has("finance.receipt.view")
        ? db
            .select({
              id: receipts.id,
              number: receipts.number,
              partyName: receipts.payerName,
              amount: receipts.amount,
              date: receipts.date,
              status: receipts.status,
              createdAt: receipts.createdAt,
            })
            .from(receipts)
            .orderBy(desc(receipts.createdAt))
            .limit(4)
        : Promise.resolve([]),
      perms.has("finance.voucher.view")
        ? db
            .select({
              id: paymentVouchers.id,
              number: paymentVouchers.number,
              partyName: paymentVouchers.payee,
              amount: paymentVouchers.amount,
              date: paymentVouchers.date,
              status: paymentVouchers.status,
              createdAt: paymentVouchers.createdAt,
            })
            .from(paymentVouchers)
            .orderBy(desc(paymentVouchers.createdAt))
            .limit(4)
        : Promise.resolve([]),
    ]);

    const merged = [
      ...latestReceipts.map((r) => ({
        id: r.id,
        kind: "RECEIPT" as const,
        number: r.number,
        partyName: r.partyName,
        amount: r.amount,
        date: r.date,
        status: r.status,
        ts: r.createdAt.getTime(),
      })),
      ...latestVouchers.map((v) => ({
        id: v.id,
        kind: "VOUCHER" as const,
        number: v.number,
        partyName: v.partyName,
        amount: v.amount,
        date: v.date,
        status: v.status,
        ts: v.createdAt.getTime(),
      })),
    ]
      .sort((a, b) => b.ts - a.ts)
      .slice(0, 6);

    for (const row of merged) {
      recentTransactions.push({
        id: row.id,
        kind: row.kind,
        number: row.number,
        partyName: row.partyName,
        amount: row.amount,
        date: row.date,
        status: row.status,
      });
    }
  }

  // 5. Low Stock Items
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

    lowStockCount = itemRows.filter(
      (row) => row.totalQty <= row.reorderLevel,
    ).length;
  }

  // 6. Memberships Summary, Expiring & Recent Registrations
  const showMembers = perms.has("members.member.view");
  let expiringMembershipsCount = 0;
  let totalMembers = 0;
  let activeMembers = 0;
  let pendingMembers = 0;
  let recentMembers: RecentMemberItem[] = [];

  if (showMembers) {
    const [latestSubs, statusRows, latestMemberRows] = await Promise.all([
      db
        .select({
          memberId: subscriptions.memberId,
          maxEndsAt: sql<string>`max(${subscriptions.endsAt})`,
        })
        .from(subscriptions)
        .innerJoin(members, eq(members.id, subscriptions.memberId))
        .where(
          and(eq(members.status, "ACTIVE"), eq(subscriptions.status, "ACTIVE")),
        )
        .groupBy(subscriptions.memberId),
      db
        .select({
          status: members.status,
          count: sql<number>`count(*)::int`,
        })
        .from(members)
        .groupBy(members.status),
      db
        .select({
          id: members.id,
          fullName: members.fullName,
          applicationNo: members.applicationNo,
          categoryName: membershipCategories.nameAr,
          status: members.status,
          applicationDate: members.applicationDate,
        })
        .from(members)
        .innerJoin(
          membershipCategories,
          eq(membershipCategories.id, members.categoryId),
        )
        .orderBy(desc(members.createdAt))
        .limit(5),
    ]);

    expiringMembershipsCount = latestSubs.filter(
      (s) => s.maxEndsAt >= todayIso && s.maxEndsAt <= in30DaysIso,
    ).length;

    for (const r of statusRows) {
      totalMembers += r.count;
      if (r.status === "ACTIVE") activeMembers += r.count;
      if (r.status === "PENDING" || r.status === "REVIEWED")
        pendingMembers += r.count;
    }

    recentMembers = latestMemberRows;
  }

  // 7. Budget Execution Chart
  const showBudgetChart = perms.has("finance.budget.view") && Boolean(openFy);
  const budgetItems: BudgetChartPoint[] = [];

  if (showBudgetChart && openFy) {
    const [lines, postedReceipts, paidVouchers] = await Promise.all([
      db
        .select({
          id: budgetLines.id,
          code: budgetLines.code,
          name: budgetLines.name,
          type: budgetLines.type,
          plannedAmount: budgetLines.plannedAmount,
        })
        .from(budgetLines)
        .where(
          and(
            eq(budgetLines.fiscalYearId, openFy.id),
            eq(budgetLines.isActive, true),
          ),
        ),
      db
        .select({
          budgetLineId: receipts.budgetLineId,
          amount: receipts.amount,
        })
        .from(receipts)
        .where(
          and(
            eq(receipts.fiscalYearId, openFy.id),
            inArray(receipts.status, ["POSTED", "REVERSED"]),
          ),
        ),
      db
        .select({
          budgetLineId: paymentVouchers.budgetLineId,
          amount: paymentVouchers.amount,
        })
        .from(paymentVouchers)
        .where(
          and(
            eq(paymentVouchers.fiscalYearId, openFy.id),
            inArray(paymentVouchers.status, ["PAID", "REVERSED"]),
          ),
        ),
    ]);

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
        name: line.name.length > 20 ? `${line.name.slice(0, 20)}…` : line.name,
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
          : "لا توجد معاملات معلّقة",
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
      show: showMembers,
      count: expiringMembershipsCount,
    },
    membershipSummary: {
      show: showMembers,
      total: totalMembers,
      active: activeMembers,
      pending: pendingMembers,
    },
    budgetChart: {
      show: showBudgetChart && budgetItems.length > 0,
      fiscalYearName: openFy?.name ?? null,
      items: budgetItems,
    },
    recentTransactions: {
      show: showRecentTransactions,
      items: recentTransactions,
    },
    recentMembers: {
      show: showMembers,
      items: recentMembers,
    },
    pendingTasksList: {
      show: showTasks,
      items: pendingTasksList,
    },
  };
}
