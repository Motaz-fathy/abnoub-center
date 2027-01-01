import Decimal from "decimal.js";

const ONES = [
  "",
  "واحد",
  "اثنان",
  "ثلاثة",
  "أربعة",
  "خمسة",
  "ستة",
  "سبعة",
  "ثمانية",
  "تسعة",
  "عشرة",
  "أحد عشر",
  "اثنا عشر",
  "ثلاثة عشر",
  "أربعة عشر",
  "خمسة عشر",
  "ستة عشر",
  "سبعة عشر",
  "ثمانية عشر",
  "تسعة عشر",
];

const TENS = [
  "",
  "",
  "عشرون",
  "ثلاثون",
  "أربعون",
  "خمسون",
  "ستون",
  "سبعون",
  "ثمانون",
  "تسعون",
];

const HUNDREDS = [
  "",
  "مائة",
  "مائتان",
  "ثلاثمائة",
  "أربعمائة",
  "خمسمائة",
  "ستمائة",
  "سبعمائة",
  "ثمانمائة",
  "تسعمائة",
];

function underThousandToArabic(n: number): string {
  if (n === 0) return "";
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (h > 0) parts.push(HUNDREDS[h]);

  if (rem > 0) {
    if (rem < 20) {
      parts.push(ONES[rem]);
    } else {
      const t = Math.floor(rem / 10);
      const o = rem % 10;
      if (o > 0) {
        parts.push(`${ONES[o]} و${TENS[t]}`);
      } else {
        parts.push(TENS[t]);
      }
    }
  }
  return parts.join(" و");
}

function integerToArabicWords(num: number): string {
  if (num === 0) return "صفر";
  const parts: string[] = [];

  const millions = Math.floor(num / 1_000_000);
  const thousands = Math.floor((num % 1_000_000) / 1_000);
  const rest = num % 1_000;

  if (millions > 0) {
    if (millions === 1) parts.push("مليون");
    else if (millions === 2) parts.push("مليونان");
    else if (millions >= 3 && millions <= 10) parts.push(`${underThousandToArabic(millions)} ملايين`);
    else parts.push(`${underThousandToArabic(millions)} مليون`);
  }

  if (thousands > 0) {
    if (thousands === 1) parts.push("ألف");
    else if (thousands === 2) parts.push("ألفان");
    else if (thousands >= 3 && thousands <= 10) parts.push(`${underThousandToArabic(thousands)} آلاف`);
    else parts.push(`${underThousandToArabic(thousands)} ألف`);
  }

  if (rest > 0) {
    parts.push(underThousandToArabic(rest));
  }

  return parts.join(" و");
}

function unitLabel(n: number, singular: string, dual: string, plural: string, accusative: string): string {
  const mod100 = n % 100;
  if (n === 1) return singular;
  if (n === 2) return dual;
  if (mod100 >= 3 && mod100 <= 10) return plural;
  return accusative;
}

/**
 * Converts a monetary amount in EGP (exact decimal) into formal Arabic words
 * for paper receipt books and payment vouchers.
 */
export function tafqeetEgp(amount: string | Decimal): string {
  const d = new Decimal(amount).abs().toDecimalPlaces(2);
  const pounds = d.floor().toNumber();
  const piastres = d.minus(pounds).times(100).round().toNumber();

  const parts: string[] = [];
  if (pounds > 0 || piastres === 0) {
    const label = unitLabel(pounds, "جنيه مصري", "جنيهان مصريان", "جنيهات مصرية", "جنيهاً مصرياً");
    parts.push(`${integerToArabicWords(pounds)} ${label}`);
  }
  if (piastres > 0) {
    const pLabel = unitLabel(piastres, "قرش", "قرشان", "قروش", "قرشاً");
    parts.push(`${integerToArabicWords(piastres)} ${pLabel}`);
  }

  return `فقط ${parts.join(" و")} لا غير`;
}
