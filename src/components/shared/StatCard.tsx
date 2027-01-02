import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: string | number;
  hint?: string;
  tone?: "default" | "green" | "amber" | "red" | "blue";
}

const TONE_CLASSES: Record<NonNullable<StatCardProps["tone"]>, string> = {
  default: "bg-primary/8 text-primary",
  green: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  amber: "bg-amber-500/12 text-amber-700 dark:text-amber-400",
  red: "bg-destructive/10 text-destructive",
  blue: "bg-gold-soft text-gold",
};

export function StatCard({ icon: Icon, label, value, hint, tone = "default" }: StatCardProps) {
  return (
    <div className="flex items-start justify-between gap-2.5 rounded-lg border border-border/90 bg-card p-3 shadow-[0_1px_2px_rgba(20,27,24,0.03)] transition-colors hover:border-border">
      <div className="min-w-0 space-y-0.5">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="text-lg font-semibold tracking-tight text-foreground tabular-nums sm:text-xl">
          {value}
        </p>
        {hint && (
          <p className="truncate text-[11px] leading-relaxed text-muted-foreground">
            {hint}
          </p>
        )}
      </div>
      <div
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-md [&_svg]:size-4",
          TONE_CLASSES[tone],
        )}
      >
        <Icon />
      </div>
    </div>
  );
}
