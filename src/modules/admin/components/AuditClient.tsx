"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { type ColumnDef } from "@tanstack/react-table";
import { Eye, Search } from "lucide-react";
import { DataTable } from "@/components/shared/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatCairoDateTime } from "@/lib/dates";

export interface AuditLogItem {
  id: string;
  userId: string | null;
  userName: string | null;
  username: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  scope: string;
  before: unknown;
  after: unknown;
  ip: string | null;
  at: Date;
}

export function AuditClient({
  items,
  total,
  page,
  pageSize,
}: {
  items: AuditLogItem[];
  total: number;
  page: number;
  pageSize: number;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [actionFilter, setActionFilter] = useState(searchParams.get("action") ?? "");
  const [entityFilter, setEntityFilter] = useState(searchParams.get("entityType") ?? "");
  const [selected, setSelected] = useState<AuditLogItem | null>(null);

  function updateQuery(next: Record<string, string | number | undefined>) {
    const sp = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(next)) {
      if (v === undefined || v === "") sp.delete(k);
      else sp.set(k, String(v));
    }
    router.push(`/audit?${sp.toString()}`);
  }

  const columns: ColumnDef<AuditLogItem>[] = [
    {
      id: "at",
      header: "التوقيت (القاهرة)",
      cell: ({ row }) => (
        <span className="text-xs">{formatCairoDateTime(row.original.at)}</span>
      ),
    },
    {
      id: "user",
      header: "المستخدم",
      cell: ({ row }) =>
        row.original.userName ? (
          <div>
            <div className="font-medium">{row.original.userName}</div>
            <div className="text-muted-foreground text-xs" dir="ltr">
              @{row.original.username}
            </div>
          </div>
        ) : (
          <span className="text-muted-foreground text-xs">النظام</span>
        ),
    },
    {
      accessorKey: "action",
      header: "الإجراء",
      cell: ({ row }) => (
        <Badge variant="outline" dir="ltr">
          {row.original.action}
        </Badge>
      ),
    },
    {
      id: "entity",
      header: "الكيان",
      cell: ({ row }) => (
        <span className="text-xs" dir="ltr">
          {row.original.entityType}
        </span>
      ),
    },
    {
      accessorKey: "scope",
      header: "النطاق",
      cell: ({ row }) => <Badge variant="secondary">{row.original.scope}</Badge>,
    },
    {
      id: "details",
      header: "",
      cell: ({ row }) => (
        <Button variant="ghost" size="sm" onClick={() => setSelected(row.original)}>
          <Eye className="size-4" />
          التفاصيل
        </Button>
      ),
    },
  ];

  return (
    <>
      <DataTable
        columns={columns}
        data={items}
        emptyTitle="لا توجد سجلات تدقيق مطابقة"
        pagination={{
          page,
          pageSize,
          total,
          onPageChange: (next) => updateQuery({ page: next }),
        }}
        toolbar={
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateQuery({ action: actionFilter, entityType: entityFilter, page: 1 });
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <Input
              className="sm:w-56"
              dir="ltr"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              placeholder="Action (e.g. USER_CREATED)"
            />
            <Input
              className="sm:w-48"
              dir="ltr"
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              placeholder="Entity (e.g. User)"
            />
            <Button type="submit" variant="outline">
              <Search className="size-4" />
              تصفية
            </Button>
          </form>
        }
      />

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>تفاصيل سجل التدقيق</DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-3 text-sm">
              <div className="grid gap-1 rounded border p-2 text-xs">
                <div>
                  <strong>الإجراء:</strong> {selected.action}
                </div>
                <div>
                  <strong>الكيان:</strong> {selected.entityType} ({selected.entityId ?? "—"})
                </div>
                <div>
                  <strong>IP:</strong> {selected.ip ?? "—"}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 text-xs font-semibold">قبل التعديل (Before)</div>
                  <pre
                    dir="ltr"
                    className="bg-muted max-h-56 overflow-auto rounded p-2 text-xs"
                  >
                    {JSON.stringify(selected.before, null, 2)}
                  </pre>
                </div>
                <div>
                  <div className="mb-1 text-xs font-semibold">بعد التعديل (After)</div>
                  <pre
                    dir="ltr"
                    className="bg-muted max-h-56 overflow-auto rounded p-2 text-xs"
                  >
                    {JSON.stringify(selected.after, null, 2)}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
