"use client";

import { useState } from "react";
import {
  type ColumnDef,
  type RowData,
  type SortingState,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { cn } from "@/lib/utils";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";

declare module "@tanstack/react-table" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    mobileBlock?: boolean;
  }
}

export interface ServerPaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (nextPage: number) => void;
}

interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  isLoading?: boolean;
  error?: string | null;
  emptyTitle?: string;
  emptyDescription?: string;
  toolbar?: React.ReactNode;
  pagination?: ServerPaginationProps;
  onRowClick?: (row: TData) => void;
}

export function DataTable<TData, TValue>({
  columns,
  data,
  isLoading,
  error,
  emptyTitle = "لا توجد بيانات لعرضها",
  emptyDescription,
  toolbar,
  pagination,
  onRowClick,
}: DataTableProps<TData, TValue>) {
  const [sorting, setSorting] = useState<SortingState>([]);

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const headerById = new Map(
    table.getFlatHeaders().map((h) => [h.column.id, h]),
  );
  const totalPages = pagination
    ? Math.max(1, Math.ceil(pagination.total / pagination.pageSize))
    : 1;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {toolbar && (
        <div className="rounded-lg border border-border/90 bg-card p-3 shadow-[0_1px_2px_rgba(20,27,24,0.02)]">
          {toolbar}
        </div>
      )}

      {error ? (
        <ErrorState description={error} />
      ) : (
        <>
          {/* Mobile card layout */}
          <div className="flex flex-col gap-2.5 md:hidden">
            {isLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={`skeleton-${i}`}
                  className="flex flex-col gap-2 rounded-lg border border-border/90 bg-card p-3.5"
                >
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              ))
            ) : table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => {
                const [first, ...rest] = row.getVisibleCells();
                const hasHeader = (c: (typeof rest)[number]) => {
                  const h = c.column.columnDef.header;
                  return (
                    typeof h === "function" ||
                    (typeof h === "string" && h.trim() !== "")
                  );
                };
                const fields = rest.filter(hasHeader);
                const actions = rest.filter((c) => !hasHeader(c));
                return (
                  <div
                    key={row.id}
                    onClick={() => onRowClick?.(row.original)}
                    className={cn(
                      "flex flex-col gap-2.5 rounded-lg border border-border/90 bg-card p-3.5 text-sm shadow-[0_1px_2px_rgba(20,27,24,0.03)] transition-colors",
                      onRowClick && "cursor-pointer active:bg-muted/50",
                    )}
                  >
                    <div className="font-semibold text-foreground">
                      {flexRender(
                        first.column.columnDef.cell,
                        first.getContext(),
                      )}
                    </div>
                    {fields.length > 0 && (
                      <dl className="grid gap-1.5 border-t border-border/60 pt-2">
                        {fields.map((cell) =>
                          cell.column.columnDef.meta?.mobileBlock ? (
                            <div
                              key={cell.id}
                              className="flex flex-col gap-1 border-t border-border/60 pt-2"
                            >
                              <dt className="text-[11px] font-medium text-muted-foreground">
                                {flexRender(
                                  cell.column.columnDef.header,
                                  headerById.get(cell.column.id)!.getContext(),
                                )}
                              </dt>
                              <dd className="min-w-0 wrap-break-word text-xs">
                                {flexRender(
                                  cell.column.columnDef.cell,
                                  cell.getContext(),
                                )}
                              </dd>
                            </div>
                          ) : (
                            <div
                              key={cell.id}
                              className="flex items-start justify-between gap-3"
                            >
                              <dt className="shrink-0 text-[11px] font-medium leading-5 text-muted-foreground">
                                {flexRender(
                                  cell.column.columnDef.header,
                                  headerById.get(cell.column.id)!.getContext(),
                                )}
                              </dt>
                              <dd className="min-w-0 text-end text-xs wrap-break-word">
                                {flexRender(
                                  cell.column.columnDef.cell,
                                  cell.getContext(),
                                )}
                              </dd>
                            </div>
                          ),
                        )}
                      </dl>
                    )}
                    {actions.length > 0 && (
                      <div className="flex flex-wrap justify-end gap-1.5 border-t border-border/60 pt-2.5">
                        {actions.map((cell) => (
                          <span key={cell.id}>
                            {flexRender(
                              cell.column.columnDef.cell,
                              cell.getContext(),
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <EmptyState title={emptyTitle} description={emptyDescription} />
            )}
          </div>

          {/* Desktop table layout */}
          <div className="hidden overflow-hidden rounded-lg border border-border/90 bg-card shadow-[0_1px_2px_rgba(20,27,24,0.03)] md:block">
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id}>
                    {headerGroup.headers.map((header) => {
                      const canSort =
                        !header.isPlaceholder &&
                        header.column.getCanSort() &&
                        Boolean(
                          typeof header.column.columnDef.header === "string" &&
                            header.column.columnDef.header.trim() !== "",
                        );
                      const sorted = header.column.getIsSorted();
                      return (
                        <TableHead key={header.id}>
                          {header.isPlaceholder ? null : canSort ? (
                            <button
                              type="button"
                              onClick={header.column.getToggleSortingHandler()}
                              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                            >
                              <span>
                                {flexRender(
                                  header.column.columnDef.header,
                                  header.getContext(),
                                )}
                              </span>
                              {sorted === "asc" ? (
                                <ArrowUp className="size-3 text-primary" />
                              ) : sorted === "desc" ? (
                                <ArrowDown className="size-3 text-primary" />
                              ) : (
                                <ArrowUpDown className="size-3 opacity-40" />
                              )}
                            </button>
                          ) : (
                            flexRender(
                              header.column.columnDef.header,
                              header.getContext(),
                            )
                          )}
                        </TableHead>
                      );
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={`skeleton-${i}`}>
                      {columns.map((_, j) => (
                        <TableCell key={j}>
                          <Skeleton className="h-5 w-full" />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                ) : table.getRowModel().rows.length ? (
                  table.getRowModel().rows.map((row) => (
                    <TableRow
                      key={row.id}
                      onClick={() => onRowClick?.(row.original)}
                      className={onRowClick ? "cursor-pointer" : undefined}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <TableCell key={cell.id}>
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext(),
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                ) : (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={columns.length} className="p-4">
                      <EmptyState
                        title={emptyTitle}
                        description={emptyDescription}
                        className="border-0 bg-transparent py-10"
                      />
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {pagination && pagination.total > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
              <span className="tabular-nums">
                إجمالي السجلات:{" "}
                <strong className="font-semibold text-foreground">
                  {pagination.total}
                </strong>{" "}
                — صفحة{" "}
                <strong className="font-semibold text-foreground">
                  {pagination.page}
                </strong>{" "}
                من{" "}
                <strong className="font-semibold text-foreground">
                  {totalPages}
                </strong>
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pagination.page <= 1 || isLoading}
                  onClick={() => pagination.onPageChange(pagination.page - 1)}
                >
                  <ChevronRight className="size-3.5" />
                  السابق
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pagination.page >= totalPages || isLoading}
                  onClick={() => pagination.onPageChange(pagination.page + 1)}
                >
                  التالي
                  <ChevronLeft className="size-3.5" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
