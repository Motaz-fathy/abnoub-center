import Decimal from "decimal.js";

export type ReceiptStatus = "DRAFT" | "POSTED" | "REVERSED" | "CANCELLED";
export type VoucherStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "TREASURER_REVIEWED"
  | "DIRECTOR_REVIEWED"
  | "APPROVED"
  | "PAID"
  | "REVERSED"
  | "CANCELLED";

export function canTransitionReceipt(from: string, to: ReceiptStatus): boolean {
  const allowed: Record<string, ReceiptStatus[]> = {
    DRAFT: ["POSTED", "CANCELLED"],
    POSTED: ["REVERSED"],
  };
  return allowed[from]?.includes(to) ?? false;
}

export function canTransitionVoucher(from: string, to: VoucherStatus): boolean {
  const allowed: Record<string, VoucherStatus[]> = {
    DRAFT: ["SUBMITTED", "CANCELLED"],
    SUBMITTED: ["TREASURER_REVIEWED", "DRAFT", "CANCELLED"],
    TREASURER_REVIEWED: ["DIRECTOR_REVIEWED", "DRAFT", "CANCELLED"],
    DIRECTOR_REVIEWED: ["APPROVED", "DRAFT", "CANCELLED"],
    APPROVED: ["PAID", "DRAFT", "CANCELLED"],
    PAID: ["REVERSED"],
  };
  return allowed[from]?.includes(to) ?? false;
}

export function isBudgetOverrun(input: {
  plannedAmount: string | Decimal;
  spentAndCommitted: string | Decimal;
  newAmount: string | Decimal;
}): { overrun: boolean; projectedTotal: string; excessAmount: string } {
  const planned = new Decimal(input.plannedAmount);
  const current = new Decimal(input.spentAndCommitted);
  const added = new Decimal(input.newAmount);
  const projected = current.plus(added);
  const excess = projected.minus(planned);
  return {
    overrun: projected.gt(planned),
    projectedTotal: projected.toFixed(2),
    excessAmount: excess.gt(0) ? excess.toFixed(2) : "0.00",
  };
}

export function computeAccountBalance(input: {
  openingBalance: string | Decimal;
  postedReceiptsTotal: string | Decimal;
  paidVouchersTotal: string | Decimal;
}): string {
  return new Decimal(input.openingBalance)
    .plus(new Decimal(input.postedReceiptsTotal))
    .minus(new Decimal(input.paidVouchersTotal))
    .toFixed(2);
}
