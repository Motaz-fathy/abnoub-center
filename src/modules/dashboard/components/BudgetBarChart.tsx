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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { BudgetChartPoint } from "@/modules/dashboard/queries/dashboard-queries";

interface BudgetBarChartProps {
  fiscalYearName: string | null;
  data: BudgetChartPoint[];
}

export function BudgetBarChart({ fiscalYearName, data }: BudgetBarChartProps) {
  if (data.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>تنفيذ الميزانية — المخطط مقابل الفعلي</CardTitle>
        <CardDescription>
          مقارنة الاعتمادات المخططة بالمنفّذ الفعلي لبنود الميزانية
          {fiscalYearName ? ` (${fiscalYearName})` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="h-[320px] w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 10, right: 16, left: 8, bottom: 24 }}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11 }}
                interval={0}
                angle={-15}
                textAnchor="end"
                height={60}
              />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip
                formatter={(value) => [
                  `${Number(value ?? 0).toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })} ج.م`,
                ]}
              />
              <Legend />
              <Bar dataKey="planned" name="المخطط (ج.م)" fill="#1E3A5F" radius={[4, 4, 0, 0]} />
              <Bar dataKey="actual" name="الفعلي (ج.م)" fill="#2E7D32" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
