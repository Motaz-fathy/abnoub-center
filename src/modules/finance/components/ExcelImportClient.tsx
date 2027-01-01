"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatEgp } from "@/lib/money";
import { confirmExcelImportAction } from "@/modules/finance/actions/finance-actions";

interface PreviewData {
  sheetName: string;
  totalRows: number;
  totalAmount: string;
  validRows: {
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
  }[];
  errors: { rowNo: number; message: string }[];
}

export function ExcelImportClient({
  accounts,
}: {
  accounts: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [importType, setImportType] = useState<
    "REVENUE" | "EXPENSE" | "OPENING_BALANCES" | "MEMBERS"
  >("REVENUE");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleFileSelect(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("importType", importType);
      const res = await fetch("/api/finance/import-preview", { method: "POST", body: fd });
      if (res.status === 413) {
        toast.error("حجم الملف يتجاوز الحد المسموح به (4 ميجابايت على الاستضافة السحابية)");
        setPreview(null);
        return;
      }

      let json: { ok?: boolean; data?: PreviewData; error?: string } | null = null;
      const contentType = res.headers.get("content-type") ?? "";
      if (contentType.includes("application/json")) {
        try {
          json = (await res.json()) as { ok?: boolean; data?: PreviewData; error?: string };
        } catch {
          json = null;
        }
      } else {
        try {
          const text = await res.text();
          json = text.trim().startsWith("{")
            ? (JSON.parse(text) as { ok?: boolean; data?: PreviewData; error?: string })
            : null;
        } catch {
          json = null;
        }
      }

      if (!res.ok || !json?.ok || !json.data) {
        toast.error(json?.error ?? "تعذر تحليل الملف");
        setPreview(null);
      } else {
        setPreview(json.data);
        toast.success(`تمت معاينة ${json.data.totalRows} صفاً من الورقة ${json.data.sheetName}`);
      }
    } catch {
      toast.error("تعذر الاتصال بالخادم أثناء تحليل الملف");
      setPreview(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmImport() {
    if (!preview || preview.validRows.length === 0) return;
    setBusy(true);
    const res = await confirmExcelImportAction({
      importType,
      accountId:
        importType === "REVENUE" || importType === "EXPENSE" ? accountId : undefined,
      rows: preview.validRows,
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`تم استيراد ${res.data.importedCount} سجل بنجاح`);
    setPreview(null);
    router.refresh();
  }

  const typeLabel =
    importType === "REVENUE"
      ? "كشف الإيرادات اليومية"
      : importType === "EXPENSE"
        ? "كشف المصروفات الشهرية"
        : importType === "OPENING_BALANCES"
          ? "الأرصدة الافتتاحية للحسابات"
          : "بيانات الأعضاء (Excel)";

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-wrap flex-row items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileSpreadsheet className="text-primary size-5" />
              استيراد ملفات Excel السابقة (معاينة وتدقيق قبل الحفظ)
            </CardTitle>
            <CardDescription className="mt-1">
              حمّل نموذج Excel الجاهز للنوع المختار، املأ البيانات، ثم ارفعه للمعاينة والتأكيد قبل الحفظ.
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<a href={`/api/finance/import-template?type=${importType}`} download />}
          >
            <Download className="size-4" />
            تحميل نموذج Excel جاهز
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="grid gap-1.5">
            <Label>نوع الكشف</Label>
            <Select
              value={importType}
              onValueChange={(v) => {
                setImportType((v as typeof importType) ?? "REVENUE");
                setPreview(null);
              }}
            >
              <SelectTrigger>
                <SelectValue>{typeLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="REVENUE">كشف الإيرادات اليومية</SelectItem>
                <SelectItem value="EXPENSE">كشف المصروفات الشهرية</SelectItem>
                <SelectItem value="OPENING_BALANCES">الأرصدة الافتتاحية للحسابات</SelectItem>
                <SelectItem value="MEMBERS">بيانات الأعضاء (Excel)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {(importType === "REVENUE" || importType === "EXPENSE") && (
            <div className="grid gap-1.5">
              <Label>الحساب المالي المستهدف</Label>
              <Select value={accountId} onValueChange={(v) => setAccountId(v ?? "")}>
                <SelectTrigger>
                  <SelectValue>
                    {accounts.find((a) => a.id === accountId)?.name ?? "اختر الحساب"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="flex items-end">
            <label className="w-full cursor-pointer">
              <input
                type="file"
                accept=".xlsx,.xls"
                className="hidden"
                disabled={busy}
                onChange={(e) => handleFileSelect(e.target.files)}
              />
              <span className="bg-primary text-primary-foreground inline-flex h-9 w-full items-center justify-center gap-2 rounded-md px-4 text-sm font-medium">
                <Upload className="size-4" />
                {busy ? "جاري التحليل..." : "اختيار ملف Excel للمعاينة"}
              </span>
            </label>
          </div>
        </CardContent>
      </Card>

      {preview && (
        <Card>
          <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">
                نتائج المعاينة — {preview.sheetName}
              </CardTitle>
              <CardDescription>
                صالح للاستيراد: <strong>{preview.validRows.length}</strong> | أخطاء:{" "}
                <strong className="text-destructive">{preview.errors.length}</strong>
                {importType !== "MEMBERS" && (
                  <>
                    {" "}
                    | الإجمالي: <strong className="font-mono">{formatEgp(preview.totalAmount)}</strong>
                  </>
                )}
              </CardDescription>
            </div>
            <Button
              disabled={busy || preview.validRows.length === 0}
              onClick={handleConfirmImport}
            >
              <CheckCircle2 className="size-4" />
              تأكيد استيراد ({preview.validRows.length} سجل)
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {preview.errors.length > 0 && (
              <div className="border-destructive/30 bg-destructive/5 space-y-1 rounded-lg border p-3 text-xs">
                <div className="text-destructive font-bold">صفوف بها أخطاء (لن تُستورد):</div>
                {preview.errors.map((e) => (
                  <div key={`${e.rowNo}-${e.message}`}>
                    سطر {e.rowNo}: {e.message}
                  </div>
                ))}
              </div>
            )}

            {preview.validRows.length > 0 && (
              <div className="max-h-72 overflow-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>السطر</TableHead>
                      <TableHead>{importType === "MEMBERS" ? "تاريخ الميلاد" : "التاريخ"}</TableHead>
                      <TableHead>الاسم / الحساب</TableHead>
                      <TableHead>الفئة</TableHead>
                      <TableHead>
                        {importType === "MEMBERS" ? "الرقم القومي" : "بند الميزانية"}
                      </TableHead>
                      <TableHead>{importType === "MEMBERS" ? "المحمول" : "المبلغ"}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.validRows.map((r) => (
                      <TableRow key={r.rowNo}>
                        <TableCell>{r.rowNo}</TableCell>
                        <TableCell>{r.date || "—"}</TableCell>
                        <TableCell>{r.partyOrPayer}</TableCell>
                        <TableCell>{r.categoryName}</TableCell>
                        <TableCell>
                          {importType === "MEMBERS" ? (
                            <span className="font-mono text-xs" dir="ltr">
                              {r.nationalId}
                            </span>
                          ) : (
                            <Badge variant="outline">{r.budgetLineName ?? r.categoryName}</Badge>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {importType === "MEMBERS" ? r.phone : formatEgp(r.amount)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
