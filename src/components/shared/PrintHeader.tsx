import { PRINT_HEADER_LINES } from "@/lib/brand";
import { formatCairoDateTime } from "@/lib/dates";

interface PrintHeaderProps {
  title: string;
  subtitle?: string;
  preparedBy: string;
}

/** Official print-only header for all center reports and documents. */
export function PrintHeader({ title, subtitle, preparedBy }: PrintHeaderProps) {
  return (
    <div className="print-only mb-4 border-b pb-3">
      <div className="text-sm font-semibold">{PRINT_HEADER_LINES[0]}</div>
      <div className="text-xs text-neutral-700">{PRINT_HEADER_LINES[1]}</div>
      <div className="text-base font-bold">{PRINT_HEADER_LINES[2]}</div>
      <div className="mt-1 text-sm font-semibold">{title}</div>
      {subtitle && <div className="mt-0.5 text-xs">{subtitle}</div>}
      <div className="mt-1 text-xs text-neutral-600" suppressHydrationWarning>
        أُعد بواسطة: {preparedBy} — {formatCairoDateTime(new Date())}
      </div>
    </div>
  );
}
