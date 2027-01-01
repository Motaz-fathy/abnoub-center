import { asc, desc, eq, ilike, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  custodies,
  items,
  stockBalances,
  stockCountLines,
  stockCounts,
  stockDocuments,
  stockLines,
  users,
  warehouses,
} from "@/db/schema";
import { normalizeArabic } from "@/lib/arabic";

export async function listWarehouseOverviewQuery(search?: string) {
  const whRows = await db.select().from(warehouses).orderBy(warehouses.name);
  const whereClause = search?.trim()
    ? ilike(items.nameNormalized, `%${normalizeArabic(search.trim())}%`)
    : undefined;
  const itemRows = await db.select().from(items).where(whereClause).orderBy(asc(items.code));
  const balRows = await db.select().from(stockBalances);

  const qtyByItem = new Map<string, number>();
  for (const b of balRows) {
    qtyByItem.set(b.itemId, (qtyByItem.get(b.itemId) ?? 0) + b.quantity);
  }

  const enrichedItems = itemRows.map((it) => {
    const qty = qtyByItem.get(it.id) ?? 0;
    return {
      ...it,
      quantity: qty,
      isLowStock: it.isActive && qty <= it.reorderLevel,
    };
  });

  const pendingDocs = await db
    .select({ id: stockDocuments.id })
    .from(stockDocuments)
    .where(eq(stockDocuments.status, "DRAFT"));
  const activeCustodies = await db
    .select({ id: custodies.id })
    .from(custodies)
    .where(isNull(custodies.returnedAt));

  return {
    warehouses: whRows,
    items: enrichedItems,
    stats: {
      totalItems: enrichedItems.filter((i) => i.isActive).length,
      lowStockCount: enrichedItems.filter((i) => i.isLowStock).length,
      pendingDocsCount: pendingDocs.length,
      activeCustodiesCount: activeCustodies.length,
    },
  };
}

export async function listStockDocumentsQuery() {
  const docs = await db
    .select({
      doc: stockDocuments,
      warehouseName: warehouses.name,
      creatorName: users.fullName,
    })
    .from(stockDocuments)
    .innerJoin(warehouses, eq(stockDocuments.warehouseId, warehouses.id))
    .leftJoin(users, eq(stockDocuments.createdById, users.id))
    .orderBy(desc(stockDocuments.createdAt));

  const lines = await db
    .select({
      line: stockLines,
      itemCode: items.code,
      itemName: items.name,
      itemUnit: items.unit,
    })
    .from(stockLines)
    .innerJoin(items, eq(stockLines.itemId, items.id));

  const linesByDoc = new Map<
    string,
    { id: string; itemCode: string; itemName: string; itemUnit: string; quantity: number; unitCost: string }[]
  >();
  for (const l of lines) {
    const list = linesByDoc.get(l.line.documentId) ?? [];
    list.push({
      id: l.line.id,
      itemCode: l.itemCode,
      itemName: l.itemName,
      itemUnit: l.itemUnit,
      quantity: l.line.quantity,
      unitCost: l.line.unitCost,
    });
    linesByDoc.set(l.line.documentId, list);
  }

  return docs.map((d) => ({
    ...d.doc,
    warehouseName: d.warehouseName,
    creatorName: d.creatorName ?? "—",
    lines: linesByDoc.get(d.doc.id) ?? [],
  }));
}

export async function listCustodiesQuery() {
  const rows = await db
    .select({
      custody: custodies,
      itemCode: items.code,
      itemName: items.name,
      itemUnit: items.unit,
      warehouseName: warehouses.name,
      holderName: users.fullName,
    })
    .from(custodies)
    .innerJoin(items, eq(custodies.itemId, items.id))
    .innerJoin(warehouses, eq(custodies.warehouseId, warehouses.id))
    .innerJoin(users, eq(custodies.holderId, users.id))
    .orderBy(desc(custodies.issuedAt));

  const activeUsers = await db
    .select({ id: users.id, fullName: users.fullName, username: users.username })
    .from(users)
    .where(eq(users.isActive, true));

  return {
    items: rows.map((r) => ({
      ...r.custody,
      itemCode: r.itemCode,
      itemName: r.itemName,
      itemUnit: r.itemUnit,
      warehouseName: r.warehouseName,
      holderName: r.holderName,
    })),
    activeUsers,
  };
}

export async function listStockCountsQuery() {
  const counts = await db
    .select({
      count: stockCounts,
      warehouseName: warehouses.name,
    })
    .from(stockCounts)
    .innerJoin(warehouses, eq(stockCounts.warehouseId, warehouses.id))
    .orderBy(desc(stockCounts.createdAt));

  const lines = await db
    .select({
      line: stockCountLines,
      itemCode: items.code,
      itemName: items.name,
      itemUnit: items.unit,
    })
    .from(stockCountLines)
    .innerJoin(items, eq(stockCountLines.itemId, items.id))
    .orderBy(asc(items.code));

  const linesByCount = new Map<
    string,
    {
      id: string;
      itemCode: string;
      itemName: string;
      itemUnit: string;
      systemQuantity: number;
      countedQuantity: number;
      difference: number;
    }[]
  >();

  for (const l of lines) {
    const arr = linesByCount.get(l.line.stockCountId) ?? [];
    arr.push({
      id: l.line.id,
      itemCode: l.itemCode,
      itemName: l.itemName,
      itemUnit: l.itemUnit,
      systemQuantity: l.line.systemQuantity,
      countedQuantity: l.line.countedQuantity,
      difference: l.line.countedQuantity - l.line.systemQuantity,
    });
    linesByCount.set(l.line.stockCountId, arr);
  }

  return counts.map((c) => ({
    ...c.count,
    warehouseName: c.warehouseName,
    lines: linesByCount.get(c.count.id) ?? [],
  }));
}
