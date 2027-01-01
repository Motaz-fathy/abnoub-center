import { describe, expect, it } from "vitest";
import {
  canTransitionIncoming,
  canTransitionOutgoing,
  canViewConfidentialRole,
  getArchiveNumberingYear,
  isCorrespondenceOverdue,
} from "@/modules/archive/policies/archive-policy";

describe("Archive policy rules", () => {
  it("computes calendar vs fiscal numbering year correctly", () => {
    const aug2026 = new Date("2026-08-15T10:00:00Z");
    expect(getArchiveNumberingYear("CALENDAR_YEAR", aug2026)).toBe(2026);
    expect(getArchiveNumberingYear("FISCAL_YEAR", aug2026)).toBe(2027);
  });

  it("computes overdue dynamically and ignores CLOSED/SENT/CANCELLED", () => {
    expect(isCorrespondenceOverdue("2026-12-01", "REFERRED", "2027-01-01")).toBe(true);
    expect(isCorrespondenceOverdue("2027-01-15", "REFERRED", "2027-01-01")).toBe(false);
    expect(isCorrespondenceOverdue("2026-12-01", "CLOSED", "2027-01-01")).toBe(false);
    expect(isCorrespondenceOverdue("2026-12-01", "SENT", "2027-01-01")).toBe(false);
    expect(isCorrespondenceOverdue("2026-12-01", "CANCELLED", "2027-01-01")).toBe(false);
  });

  it("enforces incoming and outgoing state transitions", () => {
    expect(canTransitionIncoming("REGISTERED", "ANNOTATED")).toBe(true);
    expect(canTransitionIncoming("ANNOTATED", "REFERRED")).toBe(true);
    expect(canTransitionIncoming("REFERRED", "IN_PROGRESS")).toBe(true);
    expect(canTransitionIncoming("IN_PROGRESS", "CLOSED")).toBe(true);
    expect(canTransitionIncoming("CLOSED", "CANCELLED")).toBe(false);

    expect(canTransitionOutgoing("DRAFT", "APPROVED")).toBe(true);
    expect(canTransitionOutgoing("DRAFT", "SENT")).toBe(false);
    expect(canTransitionOutgoing("APPROVED", "SENT")).toBe(true);
    expect(canTransitionOutgoing("SENT", "CANCELLED")).toBe(false);
  });

  it("restricts confidential roles properly", () => {
    expect(canViewConfidentialRole(["CHAIRMAN"])).toBe(true);
    expect(canViewConfidentialRole(["AUDITOR"])).toBe(true);
    expect(canViewConfidentialRole(["EMP_ARCHIVE"])).toBe(false);
  });
});
