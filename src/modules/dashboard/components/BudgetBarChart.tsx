"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { BudgetChartPoint } from "@/modules/dashboard/queries/dashboard-queries";

interface BudgetBarChartProps {
  fiscalYearName: string | null;
  data: BudgetChartPoint[];
}

export function BudgetBarChart({ fiscalYearName, data }: BudgetBarChartProps) {
  if (data.length === 0) return null;

  return (
    <Card>
      <CardHeader className="border-b border-border/70 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>تنفيذ الميزانية — المخطط مقابل الفعلي</CardTitle>
            <CardDescription>
              مقارنة الاعتمادات المخططة بالمنفّذ الفعلي لبنود الميزانية
              {fiscalYearName ? ` (${fiscalYearName})` : ""}
            </CardDescription>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs bg-[#14452F]" />
              المخطط
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs bg-[#1E7E54]" />
              الفعلي
            </span>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-4">
        <div className="h-[300px] w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              margin={{ top: 8, right: 12, left: 4, bottom: 24 }}
              barGap={4}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#E5E3DC"
                vertical={false}
              />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: "#5B6660" }}
                axisLine={{ stroke: "#E5E3DC" }}
                tickLine={false}
                interval={0}
                angle={-15}
                textAnchor="end"
                height={58}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#5B6660" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "rgba(20, 69, 47, 0.05)" }}
                contentStyle={{
                  backgroundColor: "#FFFFFF",
                  border: "1px solid #E5E3DC",
                  borderRadius: "8px",
                  fontSize: "12px",
                  boxShadow: "0 4px 12px rgba(20, 27, 24, 0.08)",
                }}
                formatter={(value) => [
                  `${Number(value ?? 0).toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })} ج.م`,
                ]}
              />
              <Legend wrapperStyle={{ display: "none" }} />
              <Bar
                dataKey="planned"
                name="المخطط (ج.م)"
                fill="#14452F"
                radius={[3, 3, 0, 0]}
                maxBarSize={28}
              />
              <Bar
                dataKey="actual"
                name="الفعلي (ج.م)"
                fill="#1E7E54"
                radius={[3, 3, 0, 0]}
                maxBarSize={28}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
