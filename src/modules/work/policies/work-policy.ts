export type TaskStatus = "NEW" | "IN_PROGRESS" | "DONE" | "VERIFIED";

export function canTransitionTask(from: string, to: TaskStatus): boolean {
  const allowed: Record<string, TaskStatus[]> = {
    NEW: ["IN_PROGRESS"],
    IN_PROGRESS: ["DONE"],
    DONE: ["VERIFIED", "IN_PROGRESS"],
  };
  return allowed[from]?.includes(to) ?? false;
}

/**
 * Overdue is computed dynamically (never stored in DB).
 */
export function isTaskOverdue(
  dueAt: string | null | undefined,
  status: string,
  todayStr?: string,
): boolean {
  if (!dueAt || status === "VERIFIED") return false;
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
