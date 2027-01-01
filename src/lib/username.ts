/**
 * Canonical username form used for storage, uniqueness checks, and login lookup.
 * Supports Arabic (and any Unicode letters) — Arabic variants are unified so the same
 * person typing "أحمد" / "احمد" / "أَحْمَد" reaches the same account.
 */
const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
const EASTERN_ARABIC_INDIC = "۰۱۲۳۴۵۶۷۸۹";

export function normalizeUsername(raw: string): string {
  return raw
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "") // diacritics + tatweel
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(EASTERN_ARABIC_INDIC.indexOf(d)));
}

/** Letters (any language), digits, dot, underscore, hyphen — 3 to 40 characters. */
export const USERNAME_REGEX = /^[\p{L}\p{N}._-]{3,40}$/u;

export const USERNAME_RULE_MESSAGE =
  "اسم المستخدم من 3 إلى 40 حرفاً ويقبل الحروف العربية أو الإنجليزية والأرقام والرموز . _ -";

export function validateUsername(raw: string): string | null {
  const normalized = normalizeUsername(raw);
  return USERNAME_REGEX.test(normalized) ? null : USERNAME_RULE_MESSAGE;
}
