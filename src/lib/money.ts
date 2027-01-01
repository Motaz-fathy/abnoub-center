import Decimal from "decimal.js";

/**
 * Parses a decimal string or Decimal instance into a fixed 2-decimal string
 * for PostgreSQL NUMERIC(14,2) storage. Never uses JS floating-point arithmetic.
 */
export function toMoneyString(value: string | Decimal): string {
  const d = new Decimal(value);
  if (!d.isFinite()) {
    throw new Error("قيمة مالية غير صالحة");
  }
  return d.toFixed(2);
}

export function addMoney(a: string | Decimal, b: string | Decimal): string {
  return new Decimal(a).plus(new Decimal(b)).toFixed(2);
}

export function isPositiveMoney(value: string | Decimal): boolean {
  try {
    const d = new Decimal(value);
    return d.isFinite() && d.gt(0);
  } catch {
    return false;
  }
}

export function formatEgp(value: string | Decimal | null | undefined): string {
  if (value === null || value === undefined || value === "") return "0.00 ج.م";
  const d = new Decimal(value);
  const formatted = Number(d.toFixed(2)).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${formatted} ج.م`;
}
