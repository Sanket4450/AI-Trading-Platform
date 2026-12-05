'use client';

import { Area, AreaChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { formatDate, formatFraction, formatMoney, formatNumber } from '@ai-trading/contracts';

const equityConfig = {
  equity: { label: 'Equity', color: 'var(--chart-1)' },
} satisfies ChartConfig;

const drawdownConfig = {
  drawdownPct: { label: 'Drawdown', color: 'var(--chart-4)' },
} satisfies ChartConfig;

export function BacktestEquityChart({
  points,
}: {
  points: Array<{ curveDate: string; equity: number; drawdownPct: number }>;
}) {
  if (points.length === 0) {
    return (
      <p className="text-muted-foreground py-10 text-center text-xs">
        No equity points have been stored for this window yet.
      </p>
    );
  }

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <div>
        <h4 className="mb-2 text-xs font-medium uppercase tracking-wide">Equity</h4>
        <ChartContainer config={equityConfig} className="aspect-auto h-64 w-full">
          <AreaChart data={points} margin={{ left: 4, right: 8, top: 8 }}>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="curveDate"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={28}
              tickFormatter={(value) => formatDate(String(value))}
            />
            <YAxis
              width={78}
              tickLine={false}
              axisLine={false}
              domain={['auto', 'auto']}
              tickFormatter={(value) => formatNumber(Number(value))}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(value) => formatDate(String(value))}
                  formatter={(value) => formatMoney(Number(value))}
                />
              }
            />
            <Area
              dataKey="equity"
              type="monotone"
              fill="var(--color-equity)"
              fillOpacity={0.22}
              stroke="var(--color-equity)"
              strokeWidth={2}
            />
          </AreaChart>
        </ChartContainer>
      </div>

      <div>
        <h4 className="mb-2 text-xs font-medium uppercase tracking-wide">Drawdown</h4>
        <ChartContainer config={drawdownConfig} className="aspect-auto h-64 w-full">
          <LineChart data={points} margin={{ left: 4, right: 8, top: 8 }}>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="curveDate"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={28}
              tickFormatter={(value) => formatDate(String(value))}
            />
            <YAxis
              width={58}
              tickLine={false}
              axisLine={false}
              domain={[0, 'auto']}
              tickFormatter={(value) => formatFraction(Number(value))}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(value) => formatDate(String(value))}
                  formatter={(value) => formatFraction(Number(value))}
                />
              }
            />
            <Line
              dataKey="drawdownPct"
              type="monotone"
              stroke="var(--color-drawdownPct)"
              strokeWidth={2}
              dot={false}
            />
          </LineChart>
        </ChartContainer>
      </div>
    </div>
  );
}
