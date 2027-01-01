"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type ColumnDef } from "@tanstack/react-table";
import { Clock, Eye, IdCard, Plus, Search, Settings, UserCheck, Users } from "lucide-react";
import { DataTable } from "@/components/shared/DataTable";
import { StatCard } from "@/components/shared/StatCard";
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
import { MEMBER_STATUS_META } from "@/modules/members/components/status-badges";

export interface MemberListItem {
  id: string;
  applicationNo: string;
  memberNo: string | null;
  nationalIdDisplay: string;
  fullName: string;
  phone: string;
  status: string;
  applicationDate: string;
  categoryName: string;
  latestEndsAt: string | null;
}

interface MembersListClientProps {
  items: MemberListItem[];
  total: number;
  page: number;
  pageSize: number;
  stats: {
    totalAll: number;
    active: number;
    pending: number;
    awaitingPayment: number;
  };
  categories: { id: string; nameAr: string }[];
  canCreate: boolean;
  canManageSettings: boolean;
}

export function MembersListClient({
  items,
  total,
  page,
  pageSize,
  stats,
  categories,
  canCreate,
  canManageSettings,
}: MembersListClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(searchParams.get("search") ?? "");
  const statusFilter = searchParams.get("status") ?? "ALL";
  const categoryFilter = searchParams.get("categoryId") ?? "ALL";

  function updateQuery(next: Record<string, string | number | undefined>) {
    const sp = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(next)) {
      if (!v || v === "ALL") sp.delete(k);
      else sp.set(k, String(v));
    }
    router.push(`/members?${sp.toString()}`);
  }

  const columns: ColumnDef<MemberListItem>[] = [
    {
      accessorKey: "fullName",
      header: "اسم العضو / المتقدم",
      cell: ({ row }) => (
        <div>
          <Link
            href={`/members/${row.original.id}`}
            className="text-primary font-medium hover:underline"
          >
            {row.original.fullName}
          </Link>
          <div className="text-muted-foreground text-xs" dir="ltr">
            {row.original.memberNo ?? row.original.applicationNo}
          </div>
        </div>
      ),
    },
    {
      accessorKey: "categoryName",
      header: "نوع العضوية",
      cell: ({ row }) => <Badge variant="outline">{row.original.categoryName}</Badge>,
    },
    {
      accessorKey: "nationalIdDisplay",
      header: "الرقم القومي / الجواز",
      cell: ({ row }) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.original.nationalIdDisplay}
        </span>
      ),
    },
    {
      accessorKey: "phone",
      header: "المحمول",
      cell: ({ row }) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.original.phone}
        </span>
      ),
    },
    {
      accessorKey: "status",
      header: "الحالة",
      cell: ({ row }) => {
        const meta = MEMBER_STATUS_META[row.original.status] ?? {
          label: row.original.status,
          variant: "outline" as const,
        };
        return <Badge variant={meta.variant}>{meta.label}</Badge>;
      },
    },
    {
      accessorKey: "latestEndsAt",
      header: "انتهاء الاشتراك",
      cell: ({ row }) => (
        <span className="text-muted-foreground text-xs">{row.original.latestEndsAt ?? "—"}</span>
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
          render={<Link href={`/members/${row.original.id}`} />}
        >
          <Eye className="size-4" />
          الملف
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Users} label="إجمالي السجلات" value={stats.totalAll} />
        <StatCard icon={UserCheck} label="أعضاء نشطون" value={stats.active} tone="green" />
        <StatCard icon={Clock} label="قيد المراجعة والاعتماد" value={stats.pending} tone="amber" />
        <StatCard
          icon={IdCard}
          label="معتمد بانتظار السداد"
          value={stats.awaitingPayment}
          tone="blue"
        />
      </div>

      <DataTable
        columns={columns}
        data={items}
        emptyTitle="لا توجد سجلات عضوية مطابقة"
        emptyDescription="يمكنك تسجيل طلب عضوية جديد أو تعديل خيارات التصفية"
        pagination={{
          page,
          pageSize,
          total,
          onPageChange: (next) => updateQuery({ page: next }),
        }}
        toolbar={
          <div className="flex flex-wrap items-center justify-between gap-2">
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
                  placeholder="بحث بالاسم أو رقم العضوية أو الهاتف..."
                />
                <Button type="submit" variant="outline" size="icon" aria-label="بحث">
                  <Search className="size-4" />
                </Button>
              </form>

              <Select
                value={statusFilter}
                onValueChange={(v) => updateQuery({ status: v ?? "ALL", page: 1 })}
              >
                <SelectTrigger className="w-44">
                  <SelectValue>
                    {statusFilter === "ALL"
                      ? "كل الحالات"
                      : (MEMBER_STATUS_META[statusFilter]?.label ?? statusFilter)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">كل الحالات</SelectItem>
                  {Object.entries(MEMBER_STATUS_META).map(([k, meta]) => (
                    <SelectItem key={k} value={k}>
                      {meta.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={categoryFilter}
                onValueChange={(v) => updateQuery({ categoryId: v ?? "ALL", page: 1 })}
              >
                <SelectTrigger className="w-40">
                  <SelectValue>
                    {categoryFilter === "ALL"
                      ? "كل الفئات"
                      : (categories.find((c) => c.id === categoryFilter)?.nameAr ?? categoryFilter)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">كل الفئات</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.nameAr}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2">
              {canManageSettings && (
                <Button
                  variant="outline"
                  nativeButton={false}
                  render={<Link href="/members/settings" />}
                >
                  <Settings className="size-4" />
                  إعدادات العضويات
                </Button>
              )}
              {canCreate && (
                <Button nativeButton={false} render={<Link href="/members/new" />}>
                  <Plus className="size-4" />
                  تسجيل عضو جديد
                </Button>
              )}
            </div>
          </div>
        }
      />
    </div>
  );
}
