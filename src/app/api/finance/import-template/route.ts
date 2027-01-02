import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getCurrentSession } from "@/lib/auth";

export async function GET(req: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }
  if (session.user.mustChangePassword) {
    return NextResponse.json({ error: "يجب تغيير كلمة المرور أولاً" }, { status: 403 });
  }
  if (
    !session.permissions.has("finance.receipt.create") &&
    !session.permissions.has("finance.voucher.create") &&
    !session.permissions.has("finance.receipt.post") &&
    !session.permissions.has("finance.year.close")
  ) {
    return NextResponse.json({ error: "ليس لديك صلاحية تحميل النماذج" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type") ?? "REVENUE";

  let sheetName = "الإيرادات";
  let rows: Record<string, string | number>[] = [];

  if (type === "REVENUE") {
    sheetName = "الإيرادات_اليومية";
    rows = [
      {
        التاريخ: "2027-01-05",
        الدافع: "محمد حسن (محل رقم 2)",
        الفئة: "محلات تجارية",
        المبلغ: 3500,
        "رقم الإيصال": "PB-2027-101",
        البيان: "إيجار شهر يناير 2027",
      },
      {
        التاريخ: "2027-01-06",
        الدافع: "أكاديمية كرة القدم - دفعة يناير",
        الفئة: "مدرسة كرة القدم",
        المبلغ: 4200,
        "رقم الإيصال": "PB-2027-102",
        البيان: "تحصيل اشتراكات الأكاديمية",
      },
    ];
  } else if (type === "EXPENSE") {
    sheetName = "المصروفات_الشهرية";
    rows = [
      {
        التاريخ: "2027-01-10",
        المستفيد: "شركة الكهرباء",
        الفئة: "م إدارية",
        المبلغ: 1850,
        البيان: "فاتورة كهرباء شهر يناير",
      },
      {
        التاريخ: "2027-01-12",
        المستفيد: "مديرية الشباب والرياضة",
        الفئة: "مستحقات الوزارة",
        المبلغ: 4500,
        البيان: "قسط مستحقات الملعب الخماسي",
      },
    ];
  } else if (type === "OPENING_BALANCES") {
    sheetName = "الأرصدة_الافتتاحية";
    rows = [
      { الحساب: "الخزينة الرئيسية", النوع: "CASH", المبلغ: 25000 },
      { الحساب: "الحساب الجاري بالبنك", النوع: "BANK", المبلغ: 150000 },
    ];
  } else if (type === "MEMBERS") {
    sheetName = "الأعضاء";
    rows = [
      {
        الاسم: "محمود سيد إبراهيم علي",
        "الرقم القومي": "29204152500131",
        الفئة: "عضوية عاملة",
        المحمول: "01011223344",
        العنوان: "شارع بورسعيد - أبنوب",
      },
      {
        الاسم: "يوسف أحمد محمود علي",
        "الرقم القومي": "31406202500115",
        الفئة: "عضوية منتسبة",
        المحمول: "01055667788",
        العنوان: "شارع الجمهورية - أبنوب",
      },
    ];
  }

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="abnoub-template-${type.toLowerCase()}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
