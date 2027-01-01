export type StockDocType = "IN" | "OUT" | "RETURN" | "ADJUST";
export type StockDocStatus = "DRAFT" | "APPROVED" | "EXECUTED" | "CANCELLED";

export function canTransitionStockDoc(from: string, to: StockDocStatus): boolean {
  const allowed: Record<string, StockDocStatus[]> = {
    DRAFT: ["APPROVED", "CANCELLED"],
    APPROVED: ["EXECUTED", "CANCELLED"],
  };
  return allowed[from]?.includes(to) ?? false;
}

/**
 * Computes signed delta to apply to stock_balances when executing a line.
 * - IN / RETURN: +abs(qty)
 * - OUT: -abs(qty)
 * - ADJUST: signed qty (positive surplus or negative shortage)
 */
export function computeStockDelta(type: StockDocType, quantity: number): number {
  if (type === "IN" || type === "RETURN") return Math.abs(quantity);
  if (type === "OUT") return -Math.abs(quantity);
  return quantity;
}

export function applyStockDeltaOrThrow(currentQuantity: number, delta: number, itemName: string): number {
  const next = currentQuantity + delta;
  if (next < 0) {
    throw new Error(
      `لا يمكن تنفيذ الحركة: الرصيد المتاح للصنف «${itemName}» هو (${currentQuantity}) ولا يكفي لخصم (${Math.abs(delta)})`,
    );
  }
  return next;
}
