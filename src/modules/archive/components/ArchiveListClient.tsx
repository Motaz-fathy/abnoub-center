"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type ColumnDef } from "@tanstack/react-table";
import {
  AlertTriangle,
  Building2,
  Eye,
  Inbox,
  Lock,
  Plus,
  Search,
  Send,
  Timer,
} from "lucide-react";
import { DataTable } from "@/components/shared/DataTable";
import { StatCard } from "@/components/shared/StatCard";
import { PrintHeader } from "@/components/shared/PrintHeader";
import { PrintButton } from "@/modules/members/components/PrintButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ARCHIVE_STATUS_META,
  PRIORITY_LABELS,
} from "@/modules/archive/components/archive-meta";

export interface ArchiveListItem {
  id: string;
  number: string;
  direction: string;
  externalRef: string | null;
  subject: string;
  docDate: string;
  priority: string;
  confidentiality: string;
  dueAt: string | null;
  status: string;
  partyName: string;
  isOverdue: boolean;
}

export function ArchiveListClient({
  items,
  total,
  page,
  pageSize,
  stats,
  parties,
  preparedBy,
  canRegister,
}: {
  items: ArchiveListItem[];
  total: number;
  page: number;
  pageSize: number;
  stats: {
    incomingCount: number;
    outgoingCount: number;
    overdueCount: number;
    openCount: number;
  };
  parties: { id: string; name: string }[];
  preparedBy: string;
  canRegister: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(searchParams.get("search") ?? "");
  const direction = searchParams.get("direction") ?? "ALL";
  const status = searchParams.get("status") ?? "ALL";
  const priority = searchParams.get("priority") ?? "ALL";
  const partyId = searchParams.get("partyId") ?? "ALL";

  function updateQuery(next: Record<string, string | number | undefined>) {
    const sp = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(next)) {
      if (!v || v === "ALL") sp.delete(k);
      else sp.set(k, String(v));
    }
    router.push(`/archive?${sp.toString()}`);
  }

  const columns: ColumnDef<ArchiveListItem>[] = [
    {
      accessorKey: "number",
      header: "الرقم / النوع",
      cell: ({ row }) => (
        <div>
          <Link
            href={`/archive/${row.original.id}`}
            className="text-primary font-mono text-xs font-semibold hover:underline"
            dir="ltr"
          >
            {row.original.number}
          </Link>
          <div className="mt-0.5 flex items-center gap-1">
            <Badge variant="outline" className="text-[10px]">
              {row.original.direction === "INCOMING" ? "وارد" : "صادر"}
            </Badge>
            {row.original.confidentiality === "CONFIDENTIAL" && (
              <Badge variant="destructive" className="text-[10px]">
                <Lock className="size-2.5" />
                سري
              </Badge>
            )}
          </div>
        </div>
      ),
    },
    {
      accessorKey: "subject",
      header: "الموضوع والجهة",
      cell: ({ row }) => (
        <div className="max-w-md">
          <Link
            href={`/archive/${row.original.id}`}
            className="font-medium hover:underline"
          >
            {row.original.subject}
          </Link>
          <div className="text-muted-foreground text-xs">
            {row.original.partyName}
            {row.original.externalRef ? ` — رقم الجهة: ${row.original.externalRef}` : ""}
          </div>
        </div>
      ),
    },
    {
      accessorKey: "priority",
      header: "الأولوية",
      cell: ({ row }) => (
        <Badge
          variant={
            row.original.priority === "IMMEDIATE"
              ? "destructive"
              : row.original.priority === "URGENT"
                ? "default"
                : "secondary"
          }
        >
          {PRIORITY_LABELS[row.original.priority] ?? row.original.priority}
        </Badge>
      ),
    },
    {
      accessorKey: "status",
      header: "الحالة",
      cell: ({ row }) => {
        const meta = ARCHIVE_STATUS_META[row.original.status] ?? {
          label: row.original.status,
          variant: "outline" as const,
        };
        return (
          <div className="flex flex-wrap gap-1">
            <Badge variant={meta.variant}>{meta.label}</Badge>
            {row.original.isOverdue && <Badge variant="destructive">متأخر</Badge>}
          </div>
        );
      },
    },
    {
      id: "dates",
      header: "التاريخ / الاستحقاق",
      cell: ({ row }) => (
        <div className="text-xs">
          <div>الخطاب: {row.original.docDate}</div>
          {row.original.dueAt && (
            <div className={row.original.isOverdue ? "text-destructive font-semibold" : "text-muted-foreground"}>
              الاستحقاق: {row.original.dueAt}
            </div>
          )}
        </div>
      ),
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link href={`/archive/${row.original.id}`} />}
        >
          <Eye className="size-4" />
          فتح
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PrintHeader
        title="سجل المراسلات (الصادر والوارد)"
        subtitle={
          direction === "INCOMING"
            ? "سجل الوارد"
            : direction === "OUTGOING"
              ? "سجل الصادر"
              : "الوارد والصادر"
        }
        preparedBy={preparedBy}
      />

      <div className="no-print grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Inbox} label="سجل الوارد" value={stats.incomingCount} />
        <StatCard icon={Send} label="سجل الصادر" value={stats.outgoingCount} tone="blue" />
        <StatCard icon={Timer} label="مراسلات مفتوحة" value={stats.openCount} tone="amber" />
        <StatCard
          icon={AlertTriangle}
          label="متأخر عن الموعد"
          value={stats.overdueCount}
          tone="red"
        />
      </div>

      <DataTable
        columns={columns}
        data={items}
        emptyTitle="لا توجد مراسلات مطابقة"
        emptyDescription="يمكنك قيد مراسلة واردة أو صادرة جديدة أو تعديل الفلاتر"
        pagination={{
          page,
          pageSize,
          total,
          onPageChange: (next) => updateQuery({ page: next }),
        }}
        toolbar={
          <div className="no-print flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  updateQuery({ search, page: 1 });
                }}
                className="flex items-center gap-1.5"
              >
                <Input
                  className="w-56"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="بحث بالموضوع أو الرقم أو الجهة..."
                />
                <Button type="submit" variant="outline" size="icon" aria-label="بحث">
                  <Search className="size-4" />
                </Button>
              </form>

              <Select
                value={direction}
                onValueChange={(v) => updateQuery({ direction: v ?? "ALL", page: 1 })}
              >
                <SelectTrigger className="w-32">
                  <SelectValue>
                    {direction === "ALL"
                      ? "الكل"
                      : direction === "INCOMING"
                        ? "الوارد"
                        : "الصادر"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">الكل</SelectItem>
                  <SelectItem value="INCOMING">الوارد</SelectItem>
                  <SelectItem value="OUTGOING">الصادر</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={status}
                onValueChange={(v) => updateQuery({ status: v ?? "ALL", page: 1 })}
              >
                <SelectTrigger className="w-40">
                  <SelectValue>
                    {status === "ALL"
                      ? "كل الحالات"
                      : (ARCHIVE_STATUS_META[status]?.label ?? status)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">كل الحالات</SelectItem>
                  {Object.entries(ARCHIVE_STATUS_META).map(([k, m]) => (
                    <SelectItem key={k} value={k}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={priority}
                onValueChange={(v) => updateQuery({ priority: v ?? "ALL", page: 1 })}
              >
                <SelectTrigger className="w-32">
                  <SelectValue>
                    {priority === "ALL"
                      ? "كل الأولويات"
                      : (PRIORITY_LABELS[priority] ?? priority)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">كل الأولويات</SelectItem>
                  {Object.entries(PRIORITY_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={partyId}
                onValueChange={(v) => updateQuery({ partyId: v ?? "ALL", page: 1 })}
              >
                <SelectTrigger className="w-44">
                  <SelectValue>
                    {partyId === "ALL"
                      ? "كل الجهات"
                      : (parties.find((p) => p.id === partyId)?.name ?? "الجهة")}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">كل الجهات</SelectItem>
                  {parties.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2">
              <PrintButton label="طباعة السجل" />
              <Button
                variant="outline"
                nativeButton={false}
                render={<Link href="/archive/parties" />}
              >
                <Building2 className="size-4" />
                الجهات
              </Button>
              {canRegister && (
                <Button nativeButton={false} render={<Link href="/archive/new" />}>
                  <Plus className="size-4" />
                  قيد مراسلة جديدة
                </Button>
              )}
            </div>
          </div>
        }
      />
    </div>
  );
}
