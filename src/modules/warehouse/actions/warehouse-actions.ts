"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import {
  custodies,
  items,
  stockBalances,
  stockCountLines,
  stockCounts,
  stockDocuments,
  stockLines,
  warehouses,
} from "@/db/schema";
import type { DbTransaction } from "@/db";
import { BusinessRuleError, createAuthorizedAction } from "@/lib/action-wrapper";
import { normalizeArabic } from "@/lib/arabic";
import { getFiscalYearEnd } from "@/lib/dates";
import { toMoneyString } from "@/lib/money";
import { nextDocumentNumber } from "@/lib/numbering";
import { assertNotSelfApproval } from "@/lib/permissions";
import {
  applyStockDeltaOrThrow,
  canTransitionStockDoc,
  computeStockDelta,
  type StockDocType,
} from "@/modules/warehouse/policies/warehouse-policy";
import {
  cancelStockDocSchema,
  createItemSchema,
  createStockCountSchema,
  createStockDocumentSchema,
  finalizeStockCountSchema,
  issueCustodySchema,
  returnCustodySchema,
  stockDocActionSchema,
  toggleItemActiveSchema,
  updateStockCountLinesSchema,
} from "@/modules/warehouse/schemas/warehouse-schemas";

/**
 * Atomically locks (FOR UPDATE) and updates stock_balances, throwing a
 * BusinessRuleError if the resulting balance would be negative.
 */
async function adjustStockBalanceAtomic(
  tx: DbTransaction,
  warehouseId: string,
  itemId: string,
  delta: number,
  userId: string,
) {
  const [item] = await tx
    .select({ id: items.id, name: items.name })
    .from(items)
    .where(eq(items.id, itemId));
  if (!item) throw new BusinessRuleError("الصنف غير موجود");

  // Ensure balance row exists before locking
  await tx
    .insert(stockBalances)
    .values({ warehouseId, itemId, quantity: 0, createdById: userId })
    .onConflictDoNothing();

  const locked = await tx.execute<{ id: string; quantity: number }>(sql`
    SELECT id, quantity FROM stock_balances
    WHERE warehouse_id = ${warehouseId} AND item_id = ${itemId}
    FOR UPDATE
  `);

  const currentQty = Number(locked[0]?.quantity ?? 0);
  let nextQty: number;
  try {
    nextQty = applyStockDeltaOrThrow(currentQty, delta, item.name);
  } catch (e) {
    throw new BusinessRuleError(e instanceof Error ? e.message : "الرصيد غير كافٍ");
  }

  await tx
    .update(stockBalances)
    .set({ quantity: nextQty, updatedAt: new Date() })
    .where(and(eq(stockBalances.warehouseId, warehouseId), eq(stockBalances.itemId, itemId)));

  return { previousQty: currentQty, nextQty };
}

export const createItemAction = createAuthorizedAction({
  permission: "warehouse.item.manage",
  schema: createItemSchema,
  handler: async ({ input, session, tx, audit }) => {
    const code = input.code.toUpperCase();
    const [dup] = await tx.select({ id: items.id }).from(items).where(eq(items.code, code));
    if (dup) throw new BusinessRuleError("كود الصنف مسجّل بالفعل");

    const [created] = await tx
      .insert(items)
      .values({
        code,
        name: input.name,
        nameNormalized: normalizeArabic(input.name),
        unit: input.unit,
        type: input.type,
        reorderLevel: input.reorderLevel,
        isActive: true,
        createdById: session.user.id,
      })
      .returning();

    await audit({
      action: "WAREHOUSE_ITEM_CREATED",
      entityType: "Item",
      entityId: created.id,
      scope: "WAREHOUSE",
      after: { code: created.code, name: created.name, type: created.type },
    });

    revalidatePath("/warehouse/items");
    revalidatePath("/warehouse");
    return created;
  },
});

export const toggleItemActiveAction = createAuthorizedAction({
  permission: "warehouse.item.manage",
  schema: toggleItemActiveSchema,
  handler: async ({ input, tx, audit }) => {
    const [before] = await tx.select().from(items).where(eq(items.id, input.itemId));
    if (!before) throw new BusinessRuleError("الصنف غير موجود");

    await tx
      .update(items)
      .set({ isActive: input.isActive, updatedAt: new Date() })
      .where(eq(items.id, before.id));

    await audit({
      action: input.isActive ? "WAREHOUSE_ITEM_ACTIVATED" : "WAREHOUSE_ITEM_DEACTIVATED",
      entityType: "Item",
      entityId: before.id,
      scope: "WAREHOUSE",
      before: { isActive: before.isActive },
      after: { isActive: input.isActive, reason: input.reason },
    });

    revalidatePath("/warehouse/items");
  },
});

export const createStockDocumentAction = createAuthorizedAction({
  permission: "warehouse.document.create",
  schema: createStockDocumentSchema,
  handler: async ({ input, session, tx, audit }) => {
    const fyEnd = getFiscalYearEnd();
    const prefixMap: Record<StockDocType, string> = {
      IN: "STK-IN",
      OUT: "STK-OUT",
      RETURN: "STK-RET",
      ADJUST: "STK-ADJ",
    };
    const number = await nextDocumentNumber(
      tx,
      `STOCK_${input.type}`,
      fyEnd,
      prefixMap[input.type],
    );

    const [doc] = await tx
      .insert(stockDocuments)
      .values({
        number,
        type: input.type,
        warehouseId: input.warehouseId,
        recipient: input.recipient || null,
        notes: input.notes || null,
        status: "DRAFT",
        createdById: session.user.id,
      })
      .returning();

    await tx.insert(stockLines).values(
      input.lines.map((l) => ({
        documentId: doc.id,
        itemId: l.itemId,
        quantity: input.type === "ADJUST" ? l.quantity : Math.abs(l.quantity),
        unitCost: l.unitCost ? toMoneyString(l.unitCost) : "0.00",
        createdById: session.user.id,
      })),
    );

    await audit({
      action: "STOCK_DOCUMENT_CREATED",
      entityType: "StockDocument",
      entityId: doc.id,
      scope: "WAREHOUSE",
      after: { number: doc.number, type: doc.type, linesCount: input.lines.length },
    });

    revalidatePath("/warehouse/documents");
    revalidatePath("/warehouse");
    return doc;
  },
});

export const approveStockDocumentAction = createAuthorizedAction({
  permission: "warehouse.document.approve",
  schema: stockDocActionSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [doc] = await tx
      .select()
      .from(stockDocuments)
      .where(eq(stockDocuments.id, input.documentId));
    if (!doc) throw new BusinessRuleError("المستند المخزني غير موجود");
    if (!canTransitionStockDoc(doc.status, "APPROVED")) {
      throw new BusinessRuleError("يمكن اعتماد المستندات في حالة «مسودة» فقط");
    }

    assertNotSelfApproval(session.user.id, doc.createdById);

    const updated = await tx
      .update(stockDocuments)
      .set({
        status: "APPROVED",
        approvedById: session.user.id,
        approvedAt: new Date(),
        version: sql`${stockDocuments.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(stockDocuments.id, doc.id), eq(stockDocuments.version, input.version)))
      .returning();

    if (updated.length === 0) throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى");

    await audit({
      action: "STOCK_DOCUMENT_APPROVED",
      entityType: "StockDocument",
      entityId: doc.id,
      scope: "WAREHOUSE",
      before: { status: doc.status },
      after: { status: "APPROVED", number: doc.number },
    });

    revalidatePath("/warehouse/documents");
    revalidatePath("/warehouse");
  },
});

export const executeStockDocumentAction = createAuthorizedAction({
  permission: "warehouse.document.execute",
  schema: stockDocActionSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [doc] = await tx
      .select()
      .from(stockDocuments)
      .where(eq(stockDocuments.id, input.documentId));
    if (!doc) throw new BusinessRuleError("المستند المخزني غير موجود");
    if (!canTransitionStockDoc(doc.status, "EXECUTED")) {
      throw new BusinessRuleError("يجب اعتماد المستند من المدير التنفيذي أولاً قبل التنفيذ");
    }

    const lines = await tx
      .select()
      .from(stockLines)
      .where(eq(stockLines.documentId, doc.id));

    if (lines.length === 0) throw new BusinessRuleError("المستند لا يحتوي على أصناف");

    const changes: { itemId: string; delta: number; nextQty: number }[] = [];
    for (const line of lines) {
      const delta = computeStockDelta(doc.type as StockDocType, line.quantity);
      const res = await adjustStockBalanceAtomic(
        tx,
        doc.warehouseId,
        line.itemId,
        delta,
        session.user.id,
      );
      changes.push({ itemId: line.itemId, delta, nextQty: res.nextQty });
    }

    const updated = await tx
      .update(stockDocuments)
      .set({
        status: "EXECUTED",
        executedById: session.user.id,
        executedAt: new Date(),
        version: sql`${stockDocuments.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(stockDocuments.id, doc.id), eq(stockDocuments.version, input.version)))
      .returning();

    if (updated.length === 0) throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى");

    await audit({
      action: "STOCK_DOCUMENT_EXECUTED",
      entityType: "StockDocument",
      entityId: doc.id,
      scope: "WAREHOUSE",
      before: { status: doc.status },
      after: { status: "EXECUTED", number: doc.number, changes },
    });

    revalidatePath("/warehouse/documents");
    revalidatePath("/warehouse");
  },
});

export const cancelStockDocumentAction = createAuthorizedAction({
  permission: "warehouse.document.create",
  schema: cancelStockDocSchema,
  handler: async ({ input, tx, audit }) => {
    const [doc] = await tx
      .select()
      .from(stockDocuments)
      .where(eq(stockDocuments.id, input.documentId));
    if (!doc) throw new BusinessRuleError("المستند غير موجود");
    if (!canTransitionStockDoc(doc.status, "CANCELLED")) {
      throw new BusinessRuleError("لا يمكن إلغاء مستند تم تنفيذه على الأرصدة بالفعل");
    }

    const updated = await tx
      .update(stockDocuments)
      .set({
        status: "CANCELLED",
        statusReason: input.reason,
        version: sql`${stockDocuments.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(stockDocuments.id, doc.id), eq(stockDocuments.version, input.version)))
      .returning();

    if (updated.length === 0) throw new BusinessRuleError("تم تعديل السجل من جلسة أخرى");

    await audit({
      action: "STOCK_DOCUMENT_CANCELLED",
      entityType: "StockDocument",
      entityId: doc.id,
      scope: "WAREHOUSE",
      before: { status: doc.status },
      after: { status: "CANCELLED", reason: input.reason },
    });

    revalidatePath("/warehouse/documents");
  },
});

export const issueCustodyAction = createAuthorizedAction({
  permission: "warehouse.custody.manage",
  schema: issueCustodySchema,
  handler: async ({ input, session, tx, audit }) => {
    await adjustStockBalanceAtomic(
      tx,
      input.warehouseId,
      input.itemId,
      -Math.abs(input.quantity),
      session.user.id,
    );

    const [created] = await tx
      .insert(custodies)
      .values({
        warehouseId: input.warehouseId,
        itemId: input.itemId,
        holderId: input.holderId,
        quantity: input.quantity,
        notes: input.notes || null,
        createdById: session.user.id,
      })
      .returning();

    await audit({
      action: "CUSTODY_ISSUED",
      entityType: "Custody",
      entityId: created.id,
      scope: "WAREHOUSE",
      after: {
        itemId: input.itemId,
        holderId: input.holderId,
        quantity: input.quantity,
      },
    });

    revalidatePath("/warehouse/custody");
    revalidatePath("/warehouse");
    return created;
  },
});

export const returnCustodyAction = createAuthorizedAction({
  permission: "warehouse.custody.manage",
  schema: returnCustodySchema,
  handler: async ({ input, session, tx, audit }) => {
    const [cust] = await tx
      .select()
      .from(custodies)
      .where(eq(custodies.id, input.custodyId));
    if (!cust) throw new BusinessRuleError("سجل العهدة غير موجود");
    if (cust.returnedAt) throw new BusinessRuleError("تم استرداد هذه العهدة بالفعل");

    await adjustStockBalanceAtomic(
      tx,
      cust.warehouseId,
      cust.itemId,
      Math.abs(cust.quantity),
      session.user.id,
    );

    await tx
      .update(custodies)
      .set({
        returnedAt: new Date(),
        returnCondition: input.returnCondition,
        updatedAt: new Date(),
      })
      .where(eq(custodies.id, cust.id));

    await audit({
      action: "CUSTODY_RETURNED",
      entityType: "Custody",
      entityId: cust.id,
      scope: "WAREHOUSE",
      after: { returnCondition: input.returnCondition, quantity: cust.quantity },
    });

    revalidatePath("/warehouse/custody");
    revalidatePath("/warehouse");
  },
});

export const createStockCountAction = createAuthorizedAction({
  permission: "warehouse.count.manage",
  schema: createStockCountSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [wh] = await tx
      .select()
      .from(warehouses)
      .where(eq(warehouses.id, input.warehouseId));
    if (!wh) throw new BusinessRuleError("المخزن غير موجود");

    const [count] = await tx
      .insert(stockCounts)
      .values({
        warehouseId: input.warehouseId,
        date: input.date,
        notes: input.notes || null,
        status: "OPEN",
        createdById: session.user.id,
      })
      .returning();

    const activeItems = await tx.select().from(items).where(eq(items.isActive, true));
    const balances = await tx
      .select()
      .from(stockBalances)
      .where(eq(stockBalances.warehouseId, input.warehouseId));
    const balMap = new Map(balances.map((b) => [b.itemId, b.quantity]));

    if (activeItems.length > 0) {
      await tx.insert(stockCountLines).values(
        activeItems.map((it) => {
          const sysQty = balMap.get(it.id) ?? 0;
          return {
            stockCountId: count.id,
            itemId: it.id,
            systemQuantity: sysQty,
            countedQuantity: sysQty,
            createdById: session.user.id,
          };
        }),
      );
    }

    await audit({
      action: "STOCK_COUNT_OPENED",
      entityType: "StockCount",
      entityId: count.id,
      scope: "WAREHOUSE",
      after: { warehouseId: input.warehouseId, date: input.date, itemsCount: activeItems.length },
    });

    revalidatePath("/warehouse/counts");
    return count;
  },
});

export const updateStockCountLinesAction = createAuthorizedAction({
  permission: "warehouse.count.manage",
  schema: updateStockCountLinesSchema,
  handler: async ({ input, tx, audit }) => {
    const [count] = await tx
      .select()
      .from(stockCounts)
      .where(eq(stockCounts.id, input.stockCountId));
    if (!count) throw new BusinessRuleError("محضر الجرد غير موجود");
    if (count.status !== "OPEN") throw new BusinessRuleError("لا يمكن تعديل محضر جرد معتمد");

    for (const l of input.lines) {
      await tx
        .update(stockCountLines)
        .set({ countedQuantity: l.countedQuantity, updatedAt: new Date() })
        .where(
          and(
            eq(stockCountLines.id, l.lineId),
            eq(stockCountLines.stockCountId, count.id),
          ),
        );
    }

    await audit({
      action: "STOCK_COUNT_LINES_SAVED",
      entityType: "StockCount",
      entityId: count.id,
      scope: "WAREHOUSE",
      after: { linesUpdated: input.lines.length },
    });

    revalidatePath("/warehouse/counts");
  },
});

export const finalizeStockCountAction = createAuthorizedAction({
  permission: "warehouse.count.manage",
  schema: finalizeStockCountSchema,
  handler: async ({ input, session, tx, audit }) => {
    const [count] = await tx
      .select()
      .from(stockCounts)
      .where(eq(stockCounts.id, input.stockCountId));
    if (!count) throw new BusinessRuleError("محضر الجرد غير موجود");
    if (count.status !== "OPEN") throw new BusinessRuleError("محضر الجرد معتمد بالفعل");

    const lines = await tx
      .select()
      .from(stockCountLines)
      .where(eq(stockCountLines.stockCountId, count.id));

    const diffs = lines
      .map((l) => ({ itemId: l.itemId, diff: l.countedQuantity - l.systemQuantity }))
      .filter((d) => d.diff !== 0);

    let adjustDocNumber: string | null = null;
    if (diffs.length > 0) {
      const fyEnd = getFiscalYearEnd();
      adjustDocNumber = await nextDocumentNumber(tx, "STOCK_ADJUST", fyEnd, "STK-ADJ");
      const [adjDoc] = await tx
        .insert(stockDocuments)
        .values({
          number: adjustDocNumber,
          type: "ADJUST",
          warehouseId: count.warehouseId,
          notes: `تسوية تلقائية من محضر الجرد بتاريخ ${count.date}`,
          status: "DRAFT",
          createdById: session.user.id,
        })
        .returning();

      await tx.insert(stockLines).values(
        diffs.map((d) => ({
          documentId: adjDoc.id,
          itemId: d.itemId,
          quantity: d.diff,
          unitCost: "0.00",
          createdById: session.user.id,
        })),
      );
    }

    await tx
      .update(stockCounts)
      .set({
        status: "FINALIZED",
        finalizedById: session.user.id,
        finalizedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(stockCounts.id, count.id));

    await audit({
      action: "STOCK_COUNT_FINALIZED",
      entityType: "StockCount",
      entityId: count.id,
      scope: "WAREHOUSE",
      after: { variancesCount: diffs.length, adjustDocNumber },
    });

    revalidatePath("/warehouse/counts");
    revalidatePath("/warehouse/documents");
    return { adjustDocNumber, variancesCount: diffs.length };
  },
});
