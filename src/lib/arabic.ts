/**
 * Normalizes Arabic text for search by unifying hamza forms, taa marbuta,
 * alef maqsura, and stripping diacritics (tashkeel) and tatweel.
 */
export function normalizeArabic(input: string): string {
  return input
    .trim()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "") // strip tashkeel and tatweel
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .toLowerCase();
}
