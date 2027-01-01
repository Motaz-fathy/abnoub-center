export type Gender = "MALE" | "FEMALE";

export interface ParsedEgyptianId {
  nationalId: string;
  birthDate: string; // YYYY-MM-DD
  gender: Gender;
  ageYears: number;
}

/**
 * Computes age in full years as of a reference date (defaults to today in Africa/Cairo).
 */
export function calculateAgeYears(birthDateStr: string, now: Date = new Date()): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDateStr);
  if (!match) return -1;
  const bYear = Number(match[1]);
  const bMonth = Number(match[2]);
  const bDay = Number(match[3]);

  const cairoParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const cYear = Number(cairoParts.find((p) => p.type === "year")?.value);
  const cMonth = Number(cairoParts.find((p) => p.type === "month")?.value);
  const cDay = Number(cairoParts.find((p) => p.type === "day")?.value);

  let age = cYear - bYear;
  if (cMonth < bMonth || (cMonth === bMonth && cDay < bDay)) {
    age -= 1;
  }
  return age;
}

/**
 * Parses and validates an Egyptian 14-digit National ID:
 * - Digit 1: 2 => 1900s, 3 => 2000s
 * - Digits 2..7: YYMMDD (validated as a real calendar date not in the future)
 * - Digit 13: odd => MALE, even => FEMALE
 */
export function parseEgyptianNationalId(
  rawId: string,
  now: Date = new Date(),
): { ok: true; data: ParsedEgyptianId } | { ok: false; error: string } {
  const nationalId = rawId.trim();
  if (!/^\d{14}$/.test(nationalId)) {
    return { ok: false, error: "الرقم القومي يجب أن يتكون من 14 رقماً بالضبط" };
  }

  const centuryDigit = nationalId[0];
  let century: number;
  if (centuryDigit === "2") {
    century = 1900;
  } else if (centuryDigit === "3") {
    century = 2000;
  } else {
    return { ok: false, error: "الرقم القومي غير صحيح (يجب أن يبدأ بـ 2 أو 3)" };
  }

  const yy = Number(nationalId.slice(1, 3));
  const mm = Number(nationalId.slice(3, 5));
  const dd = Number(nationalId.slice(5, 7));
  const year = century + yy;

  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) {
    return { ok: false, error: "تاريخ الميلاد المستخرج من الرقم القومي غير صحيح" };
  }

  const utcDate = new Date(Date.UTC(year, mm - 1, dd));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== mm - 1 ||
    utcDate.getUTCDate() !== dd
  ) {
    return { ok: false, error: "تاريخ الميلاد المستخرج من الرقم القومي غير صالح" };
  }

  const birthDate = `${year}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
  const ageYears = calculateAgeYears(birthDate, now);
  if (ageYears < 0) {
    return { ok: false, error: "تاريخ الميلاد في الرقم القومي لا يمكن أن يكون في المستقبل" };
  }

  const genderDigit = Number(nationalId[12]);
  const gender: Gender = genderDigit % 2 === 1 ? "MALE" : "FEMALE";

  return {
    ok: true,
    data: {
      nationalId,
      birthDate,
      gender,
      ageYears,
    },
  };
}

/**
 * Masks an Egyptian National ID for users without members.sensitive.view.
 * Example: 29501012500123 -> 29501••••••••3
 */
export function maskNationalId(nationalId: string | null | undefined): string {
  if (!nationalId) return "—";
  const trimmed = nationalId.trim();
  if (trimmed.length < 6) return "••••";
  return `${trimmed.slice(0, 5)}••••••••${trimmed.slice(-1)}`;
}
