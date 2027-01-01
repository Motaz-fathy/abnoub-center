import { describe, expect, it } from "vitest";
import {
  canTransitionReceipt,
  canTransitionVoucher,
  computeAccountBalance,
  isBudgetOverrun,
} from "@/modules/finance/policies/finance-policy";

describe("Finance workflow & calculation policies", () => {
  it("enforces receipt immutability after posting", () => {
    expect(canTransitionReceipt("DRAFT", "POSTED")).toBe(true);
    expect(canTransitionReceipt("DRAFT", "CANCELLED")).toBe(true);
    expect(canTransitionReceipt("POSTED", "CANCELLED")).toBe(false);
    expect(canTransitionReceipt("POSTED", "REVERSED")).toBe(true);
  });

  it("enforces payment voucher approval chain and prevents cancel after PAID", () => {
    expect(canTransitionVoucher("DRAFT", "SUBMITTED")).toBe(true);
    expect(canTransitionVoucher("SUBMITTED", "TREASURER_REVIEWED")).toBe(true);
    expect(canTransitionVoucher("TREASURER_REVIEWED", "DIRECTOR_REVIEWED")).toBe(true);
    expect(canTransitionVoucher("DIRECTOR_REVIEWED", "APPROVED")).toBe(true);
    expect(canTransitionVoucher("APPROVED", "PAID")).toBe(true);
    expect(canTransitionVoucher("PAID", "CANCELLED")).toBe(false);
    expect(canTransitionVoucher("PAID", "REVERSED")).toBe(true);
  });

  it("detects budget overruns using exact decimal arithmetic", () => {
    const ok = isBudgetOverrun({
      plannedAmount: "45250.00",
      spentAndCommitted: "40000.00",
      newAmount: "5250.00",
    });
    expect(ok.overrun).toBe(false);
    expect(ok.excessAmount).toBe("0.00");

    const over = isBudgetOverrun({
      plannedAmount: "45250.00",
      spentAndCommitted: "40000.00",
      newAmount: "5250.01",
    });
    expect(over.overrun).toBe(true);
    expect(over.excessAmount).toBe("0.01");
  });

  it("computes account balance deterministically without float drift", () => {
    const bal = computeAccountBalance({
      openingBalance: "1000.10",
      postedReceiptsTotal: "250.20",
      paidVouchersTotal: "50.30",
    });
    expect(bal).toBe("1200.00");
  });
});
