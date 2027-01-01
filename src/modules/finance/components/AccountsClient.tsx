"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Landmark, Pencil, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { PrintHeader } from "@/components/shared/PrintHeader";
import { PrintButton } from "@/modules/members/components/PrintButton";
import { formatEgp } from "@/lib/money";
import {
  createAccountAction,
  updateAccountAction,
} from "@/modules/finance/actions/finance-actions";

interface AccountItem {
  id: string;
  name: string;
  type: string;
  purpose: string | null;
  openingBalance: string;
  totalIn: string;
  totalOut: string;
  currentBalance: string;
  isActive: boolean;
}

interface LedgerEntry {
  id: string;
  kind: "IN" | "OUT";
  number: string;
  date: string;
  party: string;
  description: string;
  budgetLineName: string;
  amount: string;
  runningBalance: string;
}

export function AccountsClient({
  items,
  selectedAccount,
  entries,
  preparedBy,
  canManage,
}: {
  items: AccountItem[];
  selectedAccount: AccountItem | null;
  entries: LedgerEntry[];
  preparedBy: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const [openCreate, setOpenCreate] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<"CASH" | "BANK">("CASH");
  const [purpose, setPurpose] = useState("");
  const [openingBalance, setOpeningBalance] = useState("0.00");
  const [busy, setBusy] = useState(false);

  const [editTarget, setEditTarget] = useState<AccountItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editPurpose, setEditPurpose] = useState("");
  const [editOpening, setEditOpening] = useState("0.00");
  const [editActive, setEditActive] = useState(true);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await createAccountAction({
      name,
      type,
      purpose: purpose || null,
      openingBalance,
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم إنشاء الحساب المالي بنجاح");
    setOpenCreate(false);
    setName("");
    setPurpose("");
    setOpeningBalance("0.00");
    router.refresh();
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    setBusy(true);
    const res = await updateAccountAction({
      accountId: editTarget.id,
      name: editName,
      purpose: editPurpose || null,
      openingBalance: editOpening,
      isActive: editActive,
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("تم تحديث بيانات الحساب");
    setEditTarget(null);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <PrintHeader
        title={`كشف حركة حساب: ${selectedAccount?.name ?? "—"}`}
        subtitle={`الرصيد الحالي: ${formatEgp(selectedAccount?.currentBalance)}`}
        preparedBy={preparedBy}
      />

      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-sm">
          اضغط على أي حساب لعرض كشف حركته التفصيلي والرصيد التراكمي.
        </p>
        <div className="flex items-center gap-2">
          <PrintButton label="طباعة كشف الحساب" />
          {canManage && (
            <Button size="sm" onClick={() => setOpenCreate(true)}>
              <Plus className="size-4" />
              إضافة حساب / خزينة
            </Button>
          )}
        </div>
      </div>

      <div className="no-print grid gap-4 sm:grid-cols-2">
        {items.map((acc) => {
          const isSelected = selectedAccount?.id === acc.id;
          return (
            <Card
              key={acc.id}
              className={`cursor-pointer transition ${
                isSelected ? "border-primary ring-primary/30 ring-2" : "hover:border-primary/50"
              }`}
              onClick={() => router.push(`/finance/accounts?accountId=${acc.id}`)}
            >
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div className="flex items-center gap-2">
                  <Landmark className="text-primary size-5" />
                  <CardTitle className="text-base">{acc.name}</CardTitle>
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge variant="outline">{acc.type === "CASH" ? "نقدي" : "بنكي"}</Badge>
                  {!acc.isActive && <Badge variant="destructive">موقوف</Badge>}
                  {canManage && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      aria-label="تعديل الحساب"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditTarget(acc);
                        setEditName(acc.name);
                        setEditPurpose(acc.purpose ?? "");
                        setEditOpening(acc.openingBalance);
                        setEditActive(acc.isActive);
                      }}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {acc.purpose && <p className="text-muted-foreground text-xs">{acc.purpose}</p>}
                <div className="grid grid-cols-2 gap-2 rounded-lg border p-3 text-xs">
                  <div>
                    <span className="text-muted-foreground block">الرصيد الافتتاحي</span>
                    <strong className="font-mono">{formatEgp(acc.openingBalance)}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">الرصيد الحالي</span>
                    <strong className="text-primary font-mono text-sm">
                      {formatEgp(acc.currentBalance)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">إجمالي المتحصلات</span>
                    <strong className="font-mono text-green-700 dark:text-green-400">
                      +{formatEgp(acc.totalIn)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">إجمالي المصروفات</span>
                    <strong className="text-destructive font-mono">
                      -{formatEgp(acc.totalOut)}
                    </strong>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Account Statement / Ledger */}
      {selectedAccount && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              كشف حركة: {selectedAccount.name} ({entries.length} حركة)
            </CardTitle>
            <CardDescription>
              الرصيد الافتتاحي: {formatEgp(selectedAccount.openingBalance)} — الرصيد الحالي:{" "}
              <strong>{formatEgp(selectedAccount.currentBalance)}</strong>
            </CardDescription>
          </CardHeader>
          <CardContent>
            {entries.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                لا توجد حركات مرحّلة أو مدفوعة على هذا الحساب بعد.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>التاريخ</TableHead>
                      <TableHead>المستند</TableHead>
                      <TableHead>الدافع / المستفيد والبيان</TableHead>
                      <TableHead>البند</TableHead>
                      <TableHead>وارد (+)</TableHead>
                      <TableHead>منصرف (-)</TableHead>
                      <TableHead>الرصيد التراكمي</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {entries.map((e) => (
                      <TableRow key={`${e.kind}-${e.id}`}>
                        <TableCell className="text-xs">{e.date}</TableCell>
                        <TableCell className="font-mono text-xs" dir="ltr">
                          {e.number}
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="font-medium">{e.party}</div>
                          <div className="text-muted-foreground">{e.description}</div>
                        </TableCell>
                        <TableCell className="text-xs">{e.budgetLineName}</TableCell>
                        <TableCell className="font-mono text-xs text-green-700 dark:text-green-400">
                          {e.kind === "IN" ? formatEgp(e.amount) : "—"}
                        </TableCell>
                        <TableCell className="text-destructive font-mono text-xs">
                          {e.kind === "OUT" ? formatEgp(e.amount) : "—"}
                        </TableCell>
                        <TableCell className="font-mono text-xs font-bold">
                          {formatEgp(e.runningBalance)}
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

      {/* Create Account Dialog */}
      <Dialog open={openCreate} onOpenChange={setOpenCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>إضافة حساب مالي جديد</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid gap-1">
              <Label htmlFor="acc-name">اسم الحساب *</Label>
              <Input id="acc-name" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="grid gap-1">
              <Label>النوع</Label>
              <Select value={type} onValueChange={(v) => setType((v as "CASH" | "BANK") ?? "CASH")}>
                <SelectTrigger>
                  <SelectValue>{type === "CASH" ? "خزينة نقدية" : "حساب بنكي"}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CASH">خزينة نقدية</SelectItem>
                  <SelectItem value="BANK">حساب بنكي</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1">
              <Label htmlFor="acc-open">الرصيد الافتتاحي (ج.م)</Label>
              <Input
                id="acc-open"
                dir="ltr"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="acc-purpose">الغرض</Label>
              <Input id="acc-purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={busy}>
                حفظ
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Account Dialog */}
      <Dialog open={!!editTarget} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تعديل بيانات الحساب</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleUpdate} className="space-y-3">
            <div className="grid gap-1">
              <Label htmlFor="edit-acc-name">اسم الحساب *</Label>
              <Input
                id="edit-acc-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="edit-acc-open">الرصيد الافتتاحي (ج.م) *</Label>
              <Input
                id="edit-acc-open"
                dir="ltr"
                value={editOpening}
                onChange={(e) => setEditOpening(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="edit-acc-purpose">الغرض</Label>
              <Input
                id="edit-acc-purpose"
                value={editPurpose}
                onChange={(e) => setEditPurpose(e.target.value)}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={editActive}
                onCheckedChange={(v) => setEditActive(Boolean(v))}
              />
              <span>الحساب نشط</span>
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={busy}>
                حفظ التعديلات
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
