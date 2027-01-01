import Decimal from "decimal.js";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  accounts,
  budgetLines,
  correspondences,
  custodies,
  fiscalYears,
  items,
  members,
  membershipCategories,
  paymentVouchers,
  receipts,
  referrals,
  stockBalances,
  subscriptions,
  tasks,
  users,
  warehouses,
} from "@/db/schema";

function getCairoIsoDate(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

// ----------------------------------------------------------------------------
// 1. Monthly Finance Report
// ----------------------------------------------------------------------------
export interface MonthlyFinanceReport {
  fiscalYearName: string | null;
  totalIncome: string;
  totalExpense: string;
  netBalance: string;
  monthlyRows: Array<{
    month: string;
    income: string;
    expense: string;
    net: string;
  }>;
  budgetRows: Array<{
    code: string;
    name: string;
    type: string;
    planned: string;
    actual: string;
    variance: string;
  }>;
  accountRows: Array<{
    name: string;
    type: string;
    openingBalance: string;
    inflow: string;
    outflow: string;
    currentBalance: string;
  }>;
}

export async function getMonthlyFinanceReportQuery(): Promise<MonthlyFinanceReport> {
  const [openFy] = await db
    .select()
    .from(fiscalYears)
    .where(eq(fiscalYears.status, "OPEN"))
    .limit(1);

  const fyId = openFy?.id;

  const receiptRows = fyId
    ? await db
        .select({
          date: receipts.date,
          amount: receipts.amount,
          budgetLineId: receipts.budgetLineId,
          accountId: receipts.accountId,
        })
        .from(receipts)
        .where(
          and(
            eq(receipts.fiscalYearId, fyId),
            inArray(receipts.status, ["POSTED", "REVERSED"]),
          ),
        )
    : [];

  const voucherRows = fyId
    ? await db
        .select({
          date: paymentVouchers.date,
          amount: paymentVouchers.amount,
          budgetLineId: paymentVouchers.budgetLineId,
          accountId: paymentVouchers.accountId,
        })
        .from(paymentVouchers)
        .where(
          and(
            eq(paymentVouchers.fiscalYearId, fyId),
            inArray(paymentVouchers.status, ["PAID", "REVERSED"]),
          ),
        )
    : [];

  const monthMap = new Map<string, { income: Decimal; expense: Decimal }>();
  let totalIncome = new Decimal(0);
  let totalExpense = new Decimal(0);

  for (const r of receiptRows) {
    const amt = new Decimal(r.amount);
    totalIncome = totalIncome.plus(amt);
    const ym = r.date.slice(0, 7);
    const entry = monthMap.get(ym) ?? { income: new Decimal(0), expense: new Decimal(0) };
    entry.income = entry.income.plus(amt);
    monthMap.set(ym, entry);
  }

  for (const v of voucherRows) {
    const amt = new Decimal(v.amount);
    totalExpense = totalExpense.plus(amt);
    const ym = v.date.slice(0, 7);
    const entry = monthMap.get(ym) ?? { income: new Decimal(0), expense: new Decimal(0) };
    entry.expense = entry.expense.plus(amt);
    monthMap.set(ym, entry);
  }

  const monthlyRows = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, vals]) => ({
      month,
      income: vals.income.toFixed(2),
      expense: vals.expense.toFixed(2),
      net: vals.income.minus(vals.expense).toFixed(2),
    }));

  const lines = fyId
    ? await db
        .select()
        .from(budgetLines)
        .where(and(eq(budgetLines.fiscalYearId, fyId), eq(budgetLines.isActive, true)))
    : [];

  const incomeByLine = new Map<string, Decimal>();
  for (const r of receiptRows) {
    incomeByLine.set(
      r.budgetLineId,
      (incomeByLine.get(r.budgetLineId) ?? new Decimal(0)).plus(new Decimal(r.amount)),
    );
  }
  const expenseByLine = new Map<string, Decimal>();
  for (const v of voucherRows) {
    expenseByLine.set(
      v.budgetLineId,
      (expenseByLine.get(v.budgetLineId) ?? new Decimal(0)).plus(new Decimal(v.amount)),
    );
  }

  const budgetRows = lines.map((l) => {
    const planned = new Decimal(l.plannedAmount);
    const actual =
      l.type === "INCOME"
        ? (incomeByLine.get(l.id) ?? new Decimal(0))
        : (expenseByLine.get(l.id) ?? new Decimal(0));
    return {
      code: l.code,
      name: l.name,
      type: l.type,
      planned: planned.toFixed(2),
      actual: actual.toFixed(2),
      variance: planned.minus(actual).toFixed(2),
    };
  });

  const allAccounts = await db.select().from(accounts).where(eq(accounts.isActive, true));
  const inflowByAcc = new Map<string, Decimal>();
  for (const r of receiptRows) {
    inflowByAcc.set(
      r.accountId,
      (inflowByAcc.get(r.accountId) ?? new Decimal(0)).plus(new Decimal(r.amount)),
    );
  }
  const outflowByAcc = new Map<string, Decimal>();
  for (const v of voucherRows) {
    outflowByAcc.set(
      v.accountId,
      (outflowByAcc.get(v.accountId) ?? new Decimal(0)).plus(new Decimal(v.amount)),
    );
  }

  const accountRows = allAccounts.map((acc) => {
    const opening = new Decimal(acc.openingBalance);
    const inflow = inflowByAcc.get(acc.id) ?? new Decimal(0);
    const outflow = outflowByAcc.get(acc.id) ?? new Decimal(0);
    return {
      name: acc.name,
      type: acc.type,
      openingBalance: opening.toFixed(2),
      inflow: inflow.toFixed(2),
      outflow: outflow.toFixed(2),
      currentBalance: opening.plus(inflow).minus(outflow).toFixed(2),
    };
  });

  return {
    fiscalYearName: openFy?.name ?? null,
    totalIncome: totalIncome.toFixed(2),
    totalExpense: totalExpense.toFixed(2),
    netBalance: totalIncome.minus(totalExpense).toFixed(2),
    monthlyRows,
    budgetRows,
    accountRows,
  };
}

// ----------------------------------------------------------------------------
// 2. Members Report
// ----------------------------------------------------------------------------
export interface MembersReport {
  totalMembers: number;
  activeCount: number;
  expiredCount: number;
  pendingCount: number;
  expiringSoonCount: number;
  byCategory: Array<{ categoryName: string; count: number }>;
  byStatus: Array<{ status: string; count: number }>;
  expiringSoonList: Array<{
    memberNo: string | null;
    fullName: string;
    phone: string;
    categoryName: string;
    endsAt: string;
  }>;
}

export async function getMembersReportQuery(): Promise<MembersReport> {
  const todayIso = getCairoIsoDate(0);
  const in30DaysIso = getCairoIsoDate(30);

  const memberRows = await db
    .select({
      id: members.id,
      memberNo: members.memberNo,
      fullName: members.fullName,
      phone: members.phone,
      status: members.status,
      categoryName: membershipCategories.nameAr,
    })
    .from(members)
    .innerJoin(membershipCategories, eq(membershipCategories.id, members.categoryId));

  const latestSubs = await db
    .select({
      memberId: subscriptions.memberId,
      maxEndsAt: sql<string>`max(${subscriptions.endsAt})`,
    })
    .from(subscriptions)
    .where(eq(subscriptions.status, "ACTIVE"))
    .groupBy(subscriptions.memberId);

  const subEndMap = new Map<string, string>();
  for (const s of latestSubs) {
    subEndMap.set(s.memberId, s.maxEndsAt);
  }

  const categoryCounts = new Map<string, number>();
  const statusCounts = new Map<string, number>();
  const expiringSoonList: MembersReport["expiringSoonList"] = [];

  let activeCount = 0;
  let expiredCount = 0;
  let pendingCount = 0;

  for (const m of memberRows) {
    categoryCounts.set(m.categoryName, (categoryCounts.get(m.categoryName) ?? 0) + 1);

    let effectiveStatus = m.status;
    const maxEndsAt = subEndMap.get(m.id);
    if (m.status === "ACTIVE" && maxEndsAt && maxEndsAt < todayIso) {
      effectiveStatus = "EXPIRED";
    }

    statusCounts.set(effectiveStatus, (statusCounts.get(effectiveStatus) ?? 0) + 1);

    if (effectiveStatus === "ACTIVE") {
      activeCount++;
      if (maxEndsAt && maxEndsAt >= todayIso && maxEndsAt <= in30DaysIso) {
        expiringSoonList.push({
          memberNo: m.memberNo,
          fullName: m.fullName,
          phone: m.phone,
          categoryName: m.categoryName,
          endsAt: maxEndsAt,
        });
      }
    } else if (effectiveStatus === "EXPIRED") {
      expiredCount++;
    } else if (
      effectiveStatus === "PENDING" ||
      effectiveStatus === "REVIEWED" ||
      effectiveStatus === "APPROVED_AWAITING_PAYMENT"
    ) {
      pendingCount++;
    }
  }

  return {
    totalMembers: memberRows.length,
    activeCount,
    expiredCount,
    pendingCount,
    expiringSoonCount: expiringSoonList.length,
    byCategory: Array.from(categoryCounts.entries()).map(([categoryName, count]) => ({
      categoryName,
      count,
    })),
    byStatus: Array.from(statusCounts.entries()).map(([status, count]) => ({
      status,
      count,
    })),
    expiringSoonList: expiringSoonList.sort((a, b) => a.endsAt.localeCompare(b.endsAt)),
  };
}

// ----------------------------------------------------------------------------
// 3. Stock & Custody Report
// ----------------------------------------------------------------------------
export interface StockReport {
  totalItems: number;
  lowStockCount: number;
  activeCustodiesCount: number;
  itemRows: Array<{
    code: string;
    name: string;
    unit: string;
    type: string;
    reorderLevel: number;
    totalQuantity: number;
    isLow: boolean;
  }>;
  custodyRows: Array<{
    itemName: string;
    warehouseName: string;
    holderName: string;
    quantity: number;
    issuedAt: string;
  }>;
}

export async function getStockReportQuery(): Promise<StockReport> {
  const itemAgg = await db
    .select({
      code: items.code,
      name: items.name,
      unit: items.unit,
      type: items.type,
      reorderLevel: items.reorderLevel,
      totalQuantity: sql<number>`coalesce(sum(${stockBalances.quantity}), 0)::int`,
    })
    .from(items)
    .leftJoin(stockBalances, eq(stockBalances.itemId, items.id))
    .where(eq(items.isActive, true))
    .groupBy(items.id, items.code, items.name, items.unit, items.type, items.reorderLevel)
    .orderBy(items.code);

  const itemRows = itemAgg.map((row) => ({
    ...row,
    isLow: row.totalQuantity <= row.reorderLevel,
  }));

  const activeCustodies = await db
    .select({
      itemName: items.name,
      warehouseName: warehouses.name,
      holderName: users.fullName,
      quantity: custodies.quantity,
      issuedAt: custodies.issuedAt,
    })
    .from(custodies)
    .innerJoin(items, eq(items.id, custodies.itemId))
    .innerJoin(warehouses, eq(warehouses.id, custodies.warehouseId))
    .innerJoin(users, eq(users.id, custodies.holderId))
    .where(isNull(custodies.returnedAt))
    .orderBy(desc(custodies.issuedAt));

  return {
    totalItems: itemRows.length,
    lowStockCount: itemRows.filter((r) => r.isLow).length,
    activeCustodiesCount: activeCustodies.length,
    itemRows,
    custodyRows: activeCustodies.map((c) => ({
      ...c,
      issuedAt: c.issuedAt.toISOString().slice(0, 10),
    })),
  };
}

// ----------------------------------------------------------------------------
// 4. Correspondence Report
// ----------------------------------------------------------------------------
export interface CorrespondenceReport {
  totalLetters: number;
  incomingCount: number;
  outgoingCount: number;
  overdueCount: number;
  totalReferrals: number;
  completedReferrals: number;
  referralCompletionRate: number;
  byStatus: Array<{ direction: string; status: string; count: number }>;
}

export async function getCorrespondenceReportQuery(): Promise<CorrespondenceReport> {
  const todayIso = getCairoIsoDate(0);

  const allLetters = await db
    .select({
      direction: correspondences.direction,
      status: correspondences.status,
      dueAt: correspondences.dueAt,
    })
    .from(correspondences);

  let incomingCount = 0;
  let outgoingCount = 0;
  let overdueCount = 0;
  const statusMap = new Map<string, number>();

  for (const l of allLetters) {
    if (l.direction === "INCOMING") incomingCount++;
    if (l.direction === "OUTGOING") outgoingCount++;
    if (
      l.dueAt &&
      l.dueAt < todayIso &&
      l.status !== "CLOSED" &&
      l.status !== "CANCELLED" &&
      l.status !== "SENT"
    ) {
      overdueCount++;
    }
    const key = `${l.direction}::${l.status}`;
    statusMap.set(key, (statusMap.get(key) ?? 0) + 1);
  }

  const allReferrals = await db
    .select({ completedAt: referrals.completedAt })
    .from(referrals);

  const totalReferrals = allReferrals.length;
  const completedReferrals = allReferrals.filter((r) => r.completedAt !== null).length;
  const referralCompletionRate =
    totalReferrals > 0 ? Math.round((completedReferrals / totalReferrals) * 100) : 0;

  return {
    totalLetters: allLetters.length,
    incomingCount,
    outgoingCount,
    overdueCount,
    totalReferrals,
    completedReferrals,
    referralCompletionRate,
    byStatus: Array.from(statusMap.entries()).map(([key, count]) => {
      const [direction, status] = key.split("::");
      return { direction, status, count };
    }),
  };
}

// ----------------------------------------------------------------------------
// 5. Tasks Completion Report
// ----------------------------------------------------------------------------
export interface TasksCompletionReport {
  totalTasks: number;
  verifiedCount: number;
  overdueCount: number;
  overallCompletionRate: number;
  byStatus: Array<{ status: string; count: number }>;
  byAssignee: Array<{
    assigneeName: string;
    total: number;
    completed: number;
    overdue: number;
    completionRate: number;
  }>;
}

export async function getTasksCompletionReportQuery(): Promise<TasksCompletionReport> {
  const todayIso = getCairoIsoDate(0);

  const allTasks = await db
    .select({
      status: tasks.status,
      dueAt: tasks.dueAt,
      assigneeId: tasks.assigneeId,
      assigneeName: users.fullName,
    })
    .from(tasks)
    .innerJoin(users, eq(users.id, tasks.assigneeId));

  const statusMap = new Map<string, number>();
  const assigneeMap = new Map<
    string,
    { assigneeName: string; total: number; completed: number; overdue: number }
  >();

  let verifiedCount = 0;
  let overdueCount = 0;

  for (const t of allTasks) {
    statusMap.set(t.status, (statusMap.get(t.status) ?? 0) + 1);
    const isCompleted = t.status === "DONE" || t.status === "VERIFIED";
    if (t.status === "VERIFIED") verifiedCount++;

    const isOverdue = Boolean(t.dueAt && t.dueAt < todayIso && !isCompleted);
    if (isOverdue) overdueCount++;

    const entry = assigneeMap.get(t.assigneeId) ?? {
      assigneeName: t.assigneeName,
      total: 0,
      completed: 0,
      overdue: 0,
    };
    entry.total++;
    if (isCompleted) entry.completed++;
    if (isOverdue) entry.overdue++;
    assigneeMap.set(t.assigneeId, entry);
  }

  const totalTasks = allTasks.length;
  const completedTotal = allTasks.filter(
    (t) => t.status === "DONE" || t.status === "VERIFIED",
  ).length;
  const overallCompletionRate =
    totalTasks > 0 ? Math.round((completedTotal / totalTasks) * 100) : 0;

  return {
    totalTasks,
    verifiedCount,
    overdueCount,
    overallCompletionRate,
    byStatus: Array.from(statusMap.entries()).map(([status, count]) => ({
      status,
      count,
    })),
    byAssignee: Array.from(assigneeMap.values())
      .map((a) => ({
        ...a,
        completionRate: a.total > 0 ? Math.round((a.completed / a.total) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total),
  };
}
