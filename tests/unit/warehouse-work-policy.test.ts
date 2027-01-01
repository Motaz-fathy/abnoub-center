import { describe, expect, it } from "vitest";
import {
  applyStockDeltaOrThrow,
  canTransitionStockDoc,
  computeStockDelta,
} from "@/modules/warehouse/policies/warehouse-policy";
import { canTransitionTask, isTaskOverdue } from "@/modules/work/policies/work-policy";

describe("Warehouse stock policies", () => {
  it("prevents negative stock balances strictly", () => {
    expect(computeStockDelta("IN", 10)).toBe(10);
    expect(computeStockDelta("OUT", 4)).toBe(-4);
    expect(computeStockDelta("RETURN", 2)).toBe(2);
    expect(computeStockDelta("ADJUST", -3)).toBe(-3);

    expect(applyStockDeltaOrThrow(10, -4, "كرة قدم")).toBe(6);
    expect(() => applyStockDeltaOrThrow(6, -7, "كرة قدم")).toThrow();
  });

  it("enforces stock document transitions", () => {
    expect(canTransitionStockDoc("DRAFT", "APPROVED")).toBe(true);
    expect(canTransitionStockDoc("DRAFT", "EXECUTED")).toBe(false);
    expect(canTransitionStockDoc("APPROVED", "EXECUTED")).toBe(true);
    expect(canTransitionStockDoc("EXECUTED", "CANCELLED")).toBe(false);
  });
});

describe("Work management task policies", () => {
  it("enforces task transitions and dynamic overdue computation", () => {
    expect(canTransitionTask("NEW", "IN_PROGRESS")).toBe(true);
    expect(canTransitionTask("NEW", "VERIFIED")).toBe(false);
    expect(canTransitionTask("IN_PROGRESS", "DONE")).toBe(true);
    expect(canTransitionTask("DONE", "VERIFIED")).toBe(true);
    expect(canTransitionTask("DONE", "IN_PROGRESS")).toBe(true);

    expect(isTaskOverdue("2026-12-20", "IN_PROGRESS", "2027-01-01")).toBe(true);
    expect(isTaskOverdue("2027-01-10", "IN_PROGRESS", "2027-01-01")).toBe(false);
    expect(isTaskOverdue("2026-12-20", "VERIFIED", "2027-01-01")).toBe(false);
  });
});
