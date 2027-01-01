const cairoDateTimeFormatter = new Intl.DateTimeFormat("ar-EG", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

const cairoDateFormatter = new Intl.DateTimeFormat("ar-EG", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function formatCairoDateTime(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  return cairoDateTimeFormatter.format(d);
}

export function formatCairoDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  return cairoDateFormatter.format(d);
}

/**
 * Returns the Egyptian youth center fiscal year (1 July - 30 June)
 * for a given UTC date (e.g., 2026-09-01 -> 2027, 2027-02-01 -> 2027).
 */
export function getFiscalYearEnd(date: Date = new Date()): number {
  const cairoParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  const year = Number(cairoParts.find((p) => p.type === "year")?.value);
  const month = Number(cairoParts.find((p) => p.type === "month")?.value);
  return month >= 7 ? year + 1 : year;
}
