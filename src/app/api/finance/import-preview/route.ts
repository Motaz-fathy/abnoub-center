import { NextResponse } from "next/server";
import Decimal from "decimal.js";
import * as XLSX from "xlsx";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  budgetLines,
  members,
  membershipCategories,
  workbookCategoryMappings,
} from "@/db/schema";
import { assertSameOrigin, getCurrentSession } from "@/lib/auth";
import { parseEgyptianNationalId } from "@/lib/egyptian-id";
import { isPositiveMoney, toMoneyString } from "@/lib/money";

export async function POST(req: Request) {
  try {
    await assertSameOrigin();
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ ok: false, error: "يرجى تسجيل الدخول" }, { status: 401 });
    }
    if (session.user.mustChangePassword) {
      return NextResponse.json({ ok: false, error: "يجب تغيير كلمة المرور أولاً" }, { status: 403 });
    }
    const canImportAny =
      session.permissions.has("finance.receipt.create") ||
      session.permissions.has("finance.voucher.create") ||
      session.permissions.has("finance.receipt.post") ||
      session.permissions.has("finance.year.close");
    if (!canImportAny) {
      return NextResponse.json(
        { ok: false, error: "ليس لديك صلاحية استيراد البيانات" },
        { status: 403 },
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const importType = String(formData.get("importType") ?? "REVENUE");

    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, error: "يرجى اختيار ملف Excel (.xlsx)" }, { status: 400 });
    }
    const maxExcelBytes = process.env.VERCEL === "1" ? 4 * 1024 * 1024 : 10 * 1024 * 1024;
    if (file.size > maxExcelBytes) {
      return NextResponse.json(
        {
          ok: false,
          error:
            process.env.VERCEL === "1"
              ? "حجم ملف Excel يتجاوز الحد الأقصى (4 ميجابايت على الاستضافة السحابية)"
              : "حجم ملف Excel يتجاوز الحد الأقصى (10 ميجابايت)",
        },
        { status: 400 },
      );
    }
    if (importType === "MEMBERS" && !session.permissions.has("members.member.create")) {
      return NextResponse.json(
        { ok: false, error: "استيراد الأعضاء يتطلب صلاحية تسجيل العضويات" },
        { status: 403 },
      );
    }
    if (
      importType === "OPENING_BALANCES" &&
      !session.permissions.has("finance.receipt.post") &&
      !session.permissions.has("finance.year.close")
    ) {
      return NextResponse.json(
        { ok: false, error: "استيراد الأرصدة الافتتاحية مخصص لأمين الصندوق أو رئيس المجلس" },
        { status: 403 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const workbook = XLSX.read(buffer, { type: "buffer" });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      return NextResponse.json({ ok: false, error: "ملف Excel فارغ" }, { status: 400 });
    }

    const sheet = workbook.Sheets[firstSheetName];
    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });

    const mappings =
      importType === "REVENUE" || importType === "EXPENSE"
        ? await db
            .select({
              categoryName: workbookCategoryMappings.categoryName,
              budgetLineId: workbookCategoryMappings.budgetLineId,
              budgetLineName: budgetLines.name,
            })
            .from(workbookCategoryMappings)
            .innerJoin(budgetLines, eq(workbookCategoryMappings.budgetLineId, budgetLines.id))
            .where(eq(workbookCategoryMappings.direction, importType))
        : [];
    const mappingByCat = new Map(mappings.map((m) => [m.categoryName.trim(), m]));

    const categories =
      importType === "MEMBERS" ? await db.select().from(membershipCategories) : [];
    const existingNids =
      importType === "MEMBERS"
        ? new Set(
            (await db.select({ nationalId: members.nationalId }).from(members))
              .map((m) => m.nationalId)
              .filter(Boolean),
          )
        : new Set<string | null>();

    const seenNids = new Set<string>();

    const validRows: {
      rowNo: number;
      date: string;
      partyOrPayer: string;
      categoryName: string;
      amount?: string;
      paperSerialNo: string | null;
      description: string | null;
      budgetLineId?: string;
      budgetLineName?: string;
      nationalId?: string | null;
      phone?: string | null;
      address?: string | null;
      categoryId?: string;
    }[] = [];
    const errors: { rowNo: number; message: string }[] = [];
    let totalAmount = new Decimal(0);

    rawRows.forEach((raw, idx) => {
      const rowNo = idx + 2;

      if (importType === "MEMBERS") {
        const nameVal = String(raw["الاسم"] ?? raw["الاسم الكامل"] ?? raw["name"] ?? "").trim();
        const nidVal = String(raw["الرقم القومي"] ?? raw["nationalId"] ?? "").replace(/\D/g, "").trim();
        const catVal = String(raw["الفئة"] ?? raw["نوع العضوية"] ?? raw["category"] ?? "").trim();
        const phoneVal = String(raw["المحمول"] ?? raw["الهاتف"] ?? raw["phone"] ?? "").trim();
        const addrVal = String(raw["العنوان"] ?? raw["address"] ?? "").trim();

        if (!nameVal) {
          errors.push({ rowNo, message: "اسم العضو مفقود" });
          return;
        }
        const parsed = parseEgyptianNationalId(nidVal);
        if (!parsed.ok) {
          errors.push({ rowNo, message: `${nameVal}: ${parsed.error}` });
          return;
        }
        if (existingNids.has(parsed.data.nationalId) || seenNids.has(parsed.data.nationalId)) {
          errors.push({ rowNo, message: `${nameVal}: الرقم القومي مكرر أو مسجّل مسبقاً` });
          return;
        }
        const matchedCat = categories.find(
          (c) =>
            c.nameAr === catVal ||
            c.key.toUpperCase() === catVal.toUpperCase() ||
            (catVal.includes("عامل") && c.key === "WORKING") ||
            (catVal.includes("منتسب") && c.key === "AFFILIATE"),
        );
        if (!matchedCat) {
          errors.push({ rowNo, message: `${nameVal}: فئة العضوية «${catVal}» غير معروفة` });
          return;
        }
        if (parsed.data.ageYears < matchedCat.minAge) {
          errors.push({
            rowNo,
            message: `${nameVal}: السن (${parsed.data.ageYears}) أقل من الحد الأدنى (${matchedCat.minAge})`,
          });
          return;
        }
        if (parsed.data.ageYears < 18) {
          errors.push({
            rowNo,
            message: `${nameVal}: القُصّر (دون 18 عاماً) يُسجَّلون من شاشة العضويات لاستيفاء إقرار ولي الأمر`,
          });
          return;
        }
        seenNids.add(parsed.data.nationalId);
        validRows.push({
          rowNo,
          date: parsed.data.birthDate,
          partyOrPayer: nameVal,
          categoryName: matchedCat.nameAr,
          paperSerialNo: null,
          description: null,
          nationalId: parsed.data.nationalId,
          phone: phoneVal || "0000000000",
          address: addrVal || "أبنوب - أسيوط",
          categoryId: matchedCat.id,
        });
        return;
      }

      const dateVal = String(raw["التاريخ"] ?? raw["date"] ?? "").trim();
      const partyVal = String(
        raw["الدافع"] ?? raw["المستفيد"] ?? raw["الحساب"] ?? raw["name"] ?? "",
      ).trim();
      const catVal = String(
        raw["الفئة"] ?? raw["البند"] ?? raw["النوع"] ?? raw["category"] ?? "",
      ).trim();
      const amtRaw = String(raw["المبلغ"] ?? raw["الرصيد"] ?? raw["amount"] ?? "")
        .replace(/,/g, "")
        .trim();
      const serialVal = String(raw["رقم الإيصال"] ?? raw["paperSerialNo"] ?? "").trim() || null;
      const descVal = String(raw["البيان"] ?? raw["description"] ?? "").trim() || null;

      if (!partyVal) {
        errors.push({ rowNo, message: "اسم الدافع / المستفيد / الحساب مفقود" });
        return;
      }
      if (!isPositiveMoney(amtRaw)) {
        errors.push({ rowNo, message: `مبلغ غير صالح (${amtRaw || "فارغ"})` });
        return;
      }

      const amount = toMoneyString(amtRaw);

      if (importType === "REVENUE" || importType === "EXPENSE") {
        const mapped = mappingByCat.get(catVal);
        if (!mapped) {
          errors.push({
            rowNo,
            message: `الفئة «${catVal || "فارغة"}» غير مربوطة ببند في الميزانية`,
          });
          return;
        }
        totalAmount = totalAmount.plus(new Decimal(amount));
        validRows.push({
          rowNo,
          date: /^\d{4}-\d{2}-\d{2}$/.test(dateVal) ? dateVal : "",
          partyOrPayer: partyVal,
          categoryName: catVal,
          amount,
          paperSerialNo: serialVal,
          description: descVal,
          budgetLineId: mapped.budgetLineId,
          budgetLineName: mapped.budgetLineName,
        });
      } else {
        totalAmount = totalAmount.plus(new Decimal(amount));
        validRows.push({
          rowNo,
          date: "",
          partyOrPayer: partyVal,
          categoryName: catVal.toUpperCase() === "BANK" ? "BANK" : "CASH",
          amount,
          paperSerialNo: null,
          description: descVal,
        });
      }
    });

    return NextResponse.json({
      ok: true,
      data: {
        sheetName: firstSheetName,
        totalRows: rawRows.length,
        validRows,
        errors,
        totalAmount: totalAmount.toFixed(2),
      },
    });
  } catch (err) {
    console.error("[ExcelImportPreview Error]", err);
    return NextResponse.json({ ok: false, error: "تعذر قراءة ملف Excel" }, { status: 400 });
  }
}
