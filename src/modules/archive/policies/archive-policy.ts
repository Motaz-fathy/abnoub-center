import { getFiscalYearEnd } from "@/lib/dates";

export type ArchiveNumberingMode = "CALENDAR_YEAR" | "FISCAL_YEAR";

export function getArchiveNumberingYear(
  mode: ArchiveNumberingMode,
  now: Date = new Date(),
): number {
  if (mode === "FISCAL_YEAR") {
    return getFiscalYearEnd(now);
  }
  const cairoYear = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
  }).format(now);
  return Number(cairoYear);
}

export function isCorrespondenceOverdue(
  dueAt: string | null | undefined,
  status: string,
  todayStr?: string,
): boolean {
  if (!dueAt) return false;
  if (status === "CLOSED" || status === "SENT" || status === "CANCELLED") return false;
  const today =
    todayStr ??
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Cairo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  return dueAt < today;
}

export function canTransitionIncoming(from: string, to: string): boolean {
  const allowed: Record<string, string[]> = {
    REGISTERED: ["ANNOTATED", "REFERRED", "CANCELLED"],
    ANNOTATED: ["REFERRED", "CLOSED", "CANCELLED"],
    REFERRED: ["IN_PROGRESS", "REFERRED", "CLOSED", "CANCELLED"],
    IN_PROGRESS: ["REFERRED", "CLOSED", "CANCELLED"],
  };
  return allowed[from]?.includes(to) ?? false;
}

export function canTransitionOutgoing(from: string, to: string): boolean {
  const allowed: Record<string, string[]> = {
    DRAFT: ["APPROVED", "CANCELLED"],
    APPROVED: ["SENT", "CANCELLED"],
  };
  return allowed[from]?.includes(to) ?? false;
}

export function canViewConfidentialRole(roleKeys: string[]): boolean {
  return roleKeys.some((r) =>
    ["CHAIRMAN", "VICE_CHAIRMAN", "EXECUTIVE_DIRECTOR", "AUDITOR"].includes(r),
  );
}
