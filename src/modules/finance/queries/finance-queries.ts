import Decimal from "decimal.js";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  accounts,
  activities,
  approvals,
  budgetLines,
  fiscalYears,
  members,
  paymentVouchers,
  receipts,
  users,
  workbookCategoryMappings,
} from "@/db/schema";
import type { AuthSession } from "@/lib/auth";
import { computeAccountBalance } from "@/modules/finance/policies/finance-policy";

export async function getActiveFiscalYearQuery() {
  const [openFy] = await db
    .select()
    .from(fiscalYears)
    .where(eq(fiscalYears.status, "OPEN"))
    .limit(1);
  if (openFy) return openFy;
  const [latest] = await db
    .select()
    .from(fiscalYears)
    .orderBy(desc(fiscalYears.startsAt))
    .limit(1);
  return latest ?? null;
}

export async function listAccountsWithBalancesQuery() {
  const accs = await db.select().from(accounts).orderBy(accounts.type, accounts.name);
  const postedRecs = await db
    .select({ accountId: receipts.accountId, amount: receipts.amount })
    .from(receipts)
    .where(inArray(receipts.status, ["POSTED", "REVERSED"]));
  const paidVchs = await db
    .select({ accountId: paymentVouchers.accountId, amount: paymentVouchers.amount })
    .from(paymentVouchers)
    .where(inArray(paymentVouchers.status, ["PAID", "REVERSED"]));

  return accs.map((a) => {
    let recSum = new Decimal(0);
    for (const r of postedRecs) {
      if (r.accountId === a.id) recSum = recSum.plus(new Decimal(r.amount));
    }
    let vchSum = new Decimal(0);
    for (const v of paidVchs) {
      if (v.accountId === a.id) vchSum = vchSum.plus(new Decimal(v.amount));
    }
    return {
      ...a,
      totalIn: recSum.toFixed(2),
      totalOut: vchSum.toFixed(2),
      currentBalance: computeAccountBalance({
        openingBalance: a.openingBalance,
        postedReceiptsTotal: recSum,
        paidVouchersTotal: vchSum,
      }),
    };
  });
}

export async function getBudgetVsActualQuery(fiscalYearId?: string) {
  const fy = fiscalYearId
    ? (await db.select().from(fiscalYears).where(eq(fiscalYears.id, fiscalYearId)))[0]
    : await getActiveFiscalYearQuery();
  if (!fy) return null;

  const lines = await db
    .select()
    .from(budgetLines)
    .where(eq(budgetLines.fiscalYearId, fy.id))
    .orderBy(asc(budgetLines.code));

  const postedRecs = await db
    .select({ budgetLineId: receipts.budgetLineId, amount: receipts.amount })
    .from(receipts)
    .where(
      and(
        eq(receipts.fiscalYearId, fy.id),
        inArray(receipts.status, ["POSTED", "REVERSED"]),
      ),
    );

  const paidVchs = await db
    .select({ budgetLineId: paymentVouchers.budgetLineId, amount: paymentVouchers.amount })
    .from(paymentVouchers)
    .where(
      and(
        eq(paymentVouchers.fiscalYearId, fy.id),
        inArray(paymentVouchers.status, ["PAID", "REVERSED"]),
      ),
    );

  const actualByLine = new Map<string, Decimal>();
  for (const r of postedRecs) {
    actualByLine.set(
      r.budgetLineId,
      (actualByLine.get(r.budgetLineId) ?? new Decimal(0)).plus(new Decimal(r.amount)),
    );
  }
  for (const v of paidVchs) {
    actualByLine.set(
      v.budgetLineId,
      (actualByLine.get(v.budgetLineId) ?? new Decimal(0)).plus(new Decimal(v.amount)),
    );
  }

  const enriched = lines.map((line) => {
    const planned = new Decimal(line.plannedAmount);
    const actual = actualByLine.get(line.id) ?? new Decimal(0);
    const remaining = planned.minus(actual);
    const extraAmount = line.extraPercent
      ? planned.times(new Decimal(line.extraPercent)).dividedBy(100)
      : new Decimal(0);
    const pct = planned.gt(0) ? actual.dividedBy(planned).times(100).toDecimalPlaces(1).toNumber() : 0;

    return {
      ...line,
      actualAmount: actual.toFixed(2),
      remainingAmount: remaining.toFixed(2),
      extraAmount: extraAmount.toFixed(2),
      executionPercent: pct,
      isOverrun: line.type !== "INCOME" && actual.gt(planned),
    };
  });

  const mappings = await db
    .select({
      id: workbookCategoryMappings.id,
      direction: workbookCategoryMappings.direction,
      categoryName: workbookCategoryMappings.categoryName,
      budgetLineId: workbookCategoryMappings.budgetLineId,
      budgetLineName: budgetLines.name,
      budgetLineCode: budgetLines.code,
    })
    .from(workbookCategoryMappings)
    .innerJoin(budgetLines, eq(workbookCategoryMappings.budgetLineId, budgetLines.id))
    .orderBy(workbookCategoryMappings.direction, workbookCategoryMappings.categoryName);

  const allFiscalYears = await db
    .select()
    .from(fiscalYears)
    .orderBy(desc(fiscalYears.startsAt));

  return {
    fiscalYear: fy,
    allFiscalYears,
    lines: enriched,
    mappings,
  };
}

export async function listReceiptsQuery(params?: { status?: string }) {
  const fy = await getActiveFiscalYearQuery();
  if (!fy) return { fiscalYear: null, items: [], runningTotal: "0.00" };

  const rows = await db
    .select({
      receipt: receipts,
      budgetLineName: budgetLines.name,
      accountName: accounts.name,
      memberName: members.fullName,
      memberNo: members.memberNo,
    })
    .from(receipts)
    .innerJoin(budgetLines, eq(receipts.budgetLineId, budgetLines.id))
    .innerJoin(accounts, eq(receipts.accountId, accounts.id))
    .leftJoin(members, eq(receipts.memberId, members.id))
    .where(eq(receipts.fiscalYearId, fy.id))
    .orderBy(asc(receipts.createdAt));

  // Compute paper-book running figures (ما قبله / المحصل / الإجمالي) in chronological order (§14.3)
  let cumulative = new Decimal(0);
  const enriched = rows.map((r) => {
    const isPosted = r.receipt.status === "POSTED" || r.receipt.status === "REVERSED";
    const previousTotal = cumulative.toFixed(2);
    const amt = new Decimal(r.receipt.amount);
    if (isPosted) {
      cumulative = cumulative.plus(amt);
    }
    const newTotal = cumulative.toFixed(2);
    return {
      ...r.receipt,
      budgetLineName: r.budgetLineName,
      accountName: r.accountName,
      memberName: r.memberName,
      memberNo: r.memberNo,
      previousTotal,
      runningTotal: newTotal,
    };
  });

  const filtered =
    params?.status && params.status !== "ALL"
      ? enriched.filter((r) => r.status === params.status)
      : enriched;

  return {
    fiscalYear: fy,
    items: filtered.reverse(),
    runningTotal: cumulative.toFixed(2),
  };
}

export async function listVouchersQuery(params?: { status?: string }) {
  const fy = await getActiveFiscalYearQuery();
  if (!fy) return { fiscalYear: null, items: [] };

  const rows = await db
    .select({
      voucher: paymentVouchers,
      budgetLineName: budgetLines.name,
      accountName: accounts.name,
      activityName: activities.name,
      creatorName: users.fullName,
    })
    .from(paymentVouchers)
    .innerJoin(budgetLines, eq(paymentVouchers.budgetLineId, budgetLines.id))
    .innerJoin(accounts, eq(paymentVouchers.accountId, accounts.id))
    .leftJoin(activities, eq(paymentVouchers.activityId, activities.id))
    .leftJoin(users, eq(paymentVouchers.createdById, users.id))
    .where(eq(paymentVouchers.fiscalYearId, fy.id))
    .orderBy(desc(paymentVouchers.createdAt));

  const filtered =
    params?.status && params.status !== "ALL"
      ? rows.filter((r) => r.voucher.status === params.status)
      : rows;

  return {
    fiscalYear: fy,
    items: filtered.map((r) => ({
      ...r.voucher,
      budgetLineName: r.budgetLineName,
      accountName: r.accountName,
      activityName: r.activityName,
      creatorName: r.creatorName ?? "—",
    })),
  };
}

export async function listApprovalsInboxQuery(session: AuthSession) {
  const fy = await getActiveFiscalYearQuery();
  if (!fy) return { pendingReceipts: [], pendingVouchers: [] };

  const pendingReceipts = session.permissions.has("finance.receipt.post")
    ? await db
        .select({
          id: receipts.id,
          number: receipts.number,
          paperSerialNo: receipts.paperSerialNo,
          date: receipts.date,
          payerName: receipts.payerName,
          amount: receipts.amount,
          purpose: receipts.purpose,
          memberId: receipts.memberId,
          createdById: receipts.createdById,
          version: receipts.version,
        })
        .from(receipts)
        .where(and(eq(receipts.fiscalYearId, fy.id), eq(receipts.status, "DRAFT")))
        .orderBy(desc(receipts.createdAt))
    : [];

  const wantedStatuses: string[] = [];
  if (session.permissions.has("finance.voucher.review_treasurer")) wantedStatuses.push("SUBMITTED");
  if (session.permissions.has("finance.voucher.review_director")) wantedStatuses.push("TREASURER_REVIEWED");
  if (session.permissions.has("finance.voucher.approve_final")) wantedStatuses.push("DIRECTOR_REVIEWED");
  if (session.permissions.has("finance.voucher.pay")) wantedStatuses.push("APPROVED");

  const pendingVouchers =
    wantedStatuses.length > 0
      ? await db
          .select({
            id: paymentVouchers.id,
            number: paymentVouchers.number,
            date: paymentVouchers.date,
            payee: paymentVouchers.payee,
            amount: paymentVouchers.amount,
            description: paymentVouchers.description,
            status: paymentVouchers.status,
            createdById: paymentVouchers.createdById,
            version: paymentVouchers.version,
            budgetLineName: budgetLines.name,
            budgetLinePlanned: budgetLines.plannedAmount,
          })
          .from(paymentVouchers)
          .innerJoin(budgetLines, eq(paymentVouchers.budgetLineId, budgetLines.id))
          .where(
            and(
              eq(paymentVouchers.fiscalYearId, fy.id),
              inArray(paymentVouchers.status, wantedStatuses),
            ),
          )
          .orderBy(desc(paymentVouchers.createdAt))
      : [];

  return { pendingReceipts, pendingVouchers };
}

export async function listActivitiesQuery() {
  const fy = await getActiveFiscalYearQuery();
  if (!fy) return { fiscalYear: null, allocationLines: [], items: [] };

  const allocationLines = await db
    .select()
    .from(budgetLines)
    .where(and(eq(budgetLines.fiscalYearId, fy.id), eq(budgetLines.type, "EXPENSE")))
    .orderBy(asc(budgetLines.code));

  const acts = await db
    .select({
      activity: activities,
      budgetLineName: budgetLines.name,
      budgetLineCode: budgetLines.code,
    })
    .from(activities)
    .innerJoin(budgetLines, eq(activities.budgetLineId, budgetLines.id))
    .where(eq(activities.fiscalYearId, fy.id))
    .orderBy(asc(activities.plannedMonth), asc(activities.name));

  const paidByActivity = await db
    .select({ activityId: paymentVouchers.activityId, amount: paymentVouchers.amount })
    .from(paymentVouchers)
    .where(
      and(
        eq(paymentVouchers.fiscalYearId, fy.id),
        inArray(paymentVouchers.status, ["PAID", "REVERSED"]),
      ),
    );

  const spentMap = new Map<string, Decimal>();
  for (const p of paidByActivity) {
    if (!p.activityId) continue;
    spentMap.set(
      p.activityId,
      (spentMap.get(p.activityId) ?? new Decimal(0)).plus(new Decimal(p.amount)),
    );
  }

  return {
    fiscalYear: fy,
    allocationLines: allocationLines.map((line) => {
      const lineActs = acts.filter((a) => a.activity.budgetLineId === line.id && a.activity.status !== "CANCELLED");
      let sumPlanned = new Decimal(0);
      for (const a of lineActs) sumPlanned = sumPlanned.plus(new Decimal(a.activity.plannedAmount));
      const diff = new Decimal(line.plannedAmount).minus(sumPlanned);
      return {
        ...line,
        activitiesPlannedTotal: sumPlanned.toFixed(2),
        unallocatedDiff: diff.toFixed(2),
        isBalanced: diff.eq(0),
      };
    }),
    items: acts.map((a) => ({
      ...a.activity,
      budgetLineName: a.budgetLineName,
      budgetLineCode: a.budgetLineCode,
      actualSpent: (spentMap.get(a.activity.id) ?? new Decimal(0)).toFixed(2),
    })),
  };
}

export async function getReceiptForPrintQuery(id: string) {
  const [target] = await db
    .select({ fiscalYearId: receipts.fiscalYearId })
    .from(receipts)
    .where(eq(receipts.id, id));
  if (!target) return null;

  const rows = await db
    .select({
      receipt: receipts,
      budgetLineName: budgetLines.name,
      accountName: accounts.name,
      memberName: members.fullName,
      memberNo: members.memberNo,
    })
    .from(receipts)
    .innerJoin(budgetLines, eq(receipts.budgetLineId, budgetLines.id))
    .innerJoin(accounts, eq(receipts.accountId, accounts.id))
    .leftJoin(members, eq(receipts.memberId, members.id))
    .where(eq(receipts.fiscalYearId, target.fiscalYearId))
    .orderBy(asc(receipts.createdAt));

  let cumulative = new Decimal(0);
  for (const r of rows) {
    const isPosted = r.receipt.status === "POSTED" || r.receipt.status === "REVERSED";
    const previousTotal = cumulative.toFixed(2);
    if (isPosted) {
      cumulative = cumulative.plus(new Decimal(r.receipt.amount));
    }
    if (r.receipt.id === id) {
      return {
        ...r.receipt,
        budgetLineName: r.budgetLineName,
        accountName: r.accountName,
        memberName: r.memberName,
        memberNo: r.memberNo,
        previousTotal,
        runningTotal: cumulative.toFixed(2),
      };
    }
  }
  return null;
}

export async function getVoucherForPrintQuery(id: string) {
  const [row] = await db
    .select({
      voucher: paymentVouchers,
      budgetLineName: budgetLines.name,
      accountName: accounts.name,
      activityName: activities.name,
    })
    .from(paymentVouchers)
    .innerJoin(budgetLines, eq(paymentVouchers.budgetLineId, budgetLines.id))
    .innerJoin(accounts, eq(paymentVouchers.accountId, accounts.id))
    .leftJoin(activities, eq(paymentVouchers.activityId, activities.id))
    .where(eq(paymentVouchers.id, id));
  if (!row) return null;

  const appRows = await db
    .select({
      step: approvals.step,
      decision: approvals.decision,
      comment: approvals.comment,
      decidedAt: approvals.decidedAt,
      userName: users.fullName,
    })
    .from(approvals)
    .innerJoin(users, eq(approvals.userId, users.id))
    .where(and(eq(approvals.entityType, "VOUCHER"), eq(approvals.entityId, id)))
    .orderBy(asc(approvals.decidedAt));

  return {
    ...row.voucher,
    budgetLineName: row.budgetLineName,
    accountName: row.accountName,
    activityName: row.activityName,
    approvals: appRows,
  };
}

export async function getAccountLedgerQuery(accountId?: string) {
  const allAccounts = await listAccountsWithBalancesQuery();
  const selected = accountId
    ? allAccounts.find((a) => a.id === accountId) ?? allAccounts[0]
    : allAccounts[0];
  if (!selected) return { accounts: [], selectedAccount: null, entries: [] };

  const recRows = await db
    .select({
      id: receipts.id,
      number: receipts.number,
      date: receipts.date,
      party: receipts.payerName,
      description: receipts.purpose,
      amount: receipts.amount,
      createdAt: receipts.createdAt,
      budgetLineName: budgetLines.name,
    })
    .from(receipts)
    .innerJoin(budgetLines, eq(receipts.budgetLineId, budgetLines.id))
    .where(
      and(
        eq(receipts.accountId, selected.id),
        inArray(receipts.status, ["POSTED", "REVERSED"]),
      ),
    );

  const vchRows = await db
    .select({
      id: paymentVouchers.id,
      number: paymentVouchers.number,
      date: paymentVouchers.date,
      party: paymentVouchers.payee,
      description: paymentVouchers.description,
      amount: paymentVouchers.amount,
      createdAt: paymentVouchers.createdAt,
      budgetLineName: budgetLines.name,
    })
    .from(paymentVouchers)
    .innerJoin(budgetLines, eq(paymentVouchers.budgetLineId, budgetLines.id))
    .where(
      and(
        eq(paymentVouchers.accountId, selected.id),
        inArray(paymentVouchers.status, ["PAID", "REVERSED"]),
      ),
    );

  const combined = [
    ...recRows.map((r) => ({ ...r, kind: "IN" as const })),
    ...vchRows.map((v) => ({ ...v, kind: "OUT" as const })),
  ].sort((a, b) => {
    const cmp = a.date.localeCompare(b.date);
    return cmp !== 0 ? cmp : a.createdAt.getTime() - b.createdAt.getTime();
  });

  let running = new Decimal(selected.openingBalance);
  const entries = combined.map((item) => {
    const amt = new Decimal(item.amount);
    running = item.kind === "IN" ? running.plus(amt) : running.minus(amt);
    return {
      id: item.id,
      kind: item.kind,
      number: item.number,
      date: item.date,
      party: item.party,
      description: item.description,
      budgetLineName: item.budgetLineName,
      amount: amt.toFixed(2),
      runningBalance: running.toFixed(2),
    };
  });

  return {
    accounts: allAccounts,
    selectedAccount: selected,
    entries: entries.reverse(),
  };
}
