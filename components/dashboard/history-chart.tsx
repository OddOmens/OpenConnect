"use client"

import * as React from "react"
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Section, Segmented, Toggle, EmptyState } from "./section"
import { Skeleton } from "@/components/ui/skeleton"
import { HISTORY_SERIES, HistorySeries, UiPrefs } from "@/lib/prefs"
import { fmtCompact, fmtDate, fmtMoney, fmtNumber } from "@/lib/format"

export interface HistoryPoint {
  date: string
  first_time: number
  redownloads: number
  updates: number
  iap: number
  impressions: number
  page_views: number
  proceeds: number
}

const COLORS: Record<HistorySeries, string> = {
  first_time: "hsl(var(--chart-1))",
  redownloads: "hsl(var(--chart-2))",
  updates: "hsl(var(--chart-3))",
  iap: "hsl(var(--chart-4))",
  impressions: "hsl(190 80% 50%)",
  page_views: "hsl(25 90% 55%)",
  proceeds: "hsl(var(--chart-5))",
}

export interface CoarseHistory {
  monthly: boolean
  yearly: boolean
  dailyFrom: string | null
  monthlyFrom: string | null
  /** Days at the start of the range that only exist inside a monthly or yearly total, so aren't counted. */
  uncounted?: { start: string; end: string } | null
}

interface Props {
  data: HistoryPoint[]
  isLoading: boolean
  coarseHistory: CoarseHistory | null
  prefs: UiPrefs
  onPrefs: (p: Partial<UiPrefs>) => void
  /** A one-day range: the chart shows the two weeks up to this day, day by day, and marks it. */
  focusDay?: string | null
  onHide: () => void
}

export function HistoryChart({ data, isLoading, coarseHistory, prefs, onPrefs, focusDay, onHide }: Props) {
  const hidden = prefs.hiddenHistorySeries
  const series = (Object.keys(HISTORY_SERIES) as HistorySeries[]).filter((s) => !hidden.includes(s))
  // Impressions and page views dwarf download counts, so they get their own (unstacked) scale.
  const VIEWS: HistorySeries[] = ["impressions", "page_views"]
  const units = series.filter((s) => s !== "proceeds" && !VIEWS.includes(s))
  const views = series.filter((s) => VIEWS.includes(s))
  const showProceeds = series.includes("proceeds")
  const toggle = (s: HistorySeries) =>
    onPrefs({ hiddenHistorySeries: hidden.includes(s) ? hidden.filter((x) => x !== s) : [...hidden, s] })

  const g = focusDay ? "day" : prefs.granularity
  const tickFormat = (d: string) =>
    fmtDate(d, g === "year" ? { year: "numeric" } : g === "month" ? { month: "short", year: "2-digit" } : { month: "short", day: "numeric" })
  const labelFormat = (d: string) =>
    fmtDate(d, g === "year" ? { year: "numeric" } : g === "month" ? { month: "long", year: "numeric" } : undefined)

  // Apple only keeps 365 days of daily and 12 months of monthly reports; older history is yearly totals.
  const monthYear = (d: string | null) => fmtDate(d, { month: "short", year: "numeric" })
  let note: string | undefined
  if (focusDay) {
    note = `The two weeks up to ${fmtDate(focusDay, { month: "short", day: "numeric" })}, which is marked.`
  } else if (coarseHistory?.yearly && g !== "year") {
    note = `Before ${monthYear(coarseHistory.monthlyFrom)} Apple only keeps yearly totals. Switch to Yearly to include them.`
  } else if (coarseHistory?.monthly && (g === "day" || g === "week")) {
    note = `${monthYear(coarseHistory.monthlyFrom)} only has a monthly total. Switch to Monthly to include it.`
  }

  const Chart = prefs.chartType === "bar" ? BarChart : prefs.chartType === "line" ? LineChart : AreaChart
  const renderSeries = (key: HistorySeries, axis: string) => {
    const common = { key, dataKey: key, name: HISTORY_SERIES[key], yAxisId: axis, stroke: COLORS[key], isAnimationActive: false }
    const stack = axis === "units" ? "units" : undefined
    if (prefs.chartType === "bar") return <Bar {...common} fill={COLORS[key]} stackId={stack} radius={[2, 2, 0, 0]} />
    if (prefs.chartType === "line") return <Line {...common} type="monotone" dot={false} strokeWidth={2} />
    return <Area {...common} type="monotone" fill={COLORS[key]} fillOpacity={0.25} stackId={stack} strokeWidth={1.5} />
  }

  return (
    <Section
      title="History"
      description={note}
      onHide={onHide}
      actions={
        <>
          {!focusDay && <Segmented
            value={prefs.granularity}
            onChange={(granularity) => onPrefs({ granularity })}
            options={[
              { value: "day", label: "Daily" },
              { value: "week", label: "Weekly" },
              { value: "month", label: "Monthly" },
              { value: "year", label: "Yearly" },
            ]}
          />}
          <Segmented
            value={prefs.chartType}
            onChange={(chartType) => onPrefs({ chartType })}
            options={[
              { value: "area", label: "Area" },
              { value: "bar", label: "Bar" },
              { value: "line", label: "Line" },
            ]}
          />
        </>
      }
    >
      <div className="mb-4 flex flex-wrap gap-2">
        {(Object.keys(HISTORY_SERIES) as HistorySeries[]).map((s) => (
          <Toggle key={s} active={!hidden.includes(s)} onClick={() => toggle(s)} color={COLORS[s]}>
            {HISTORY_SERIES[s]}
          </Toggle>
        ))}
      </div>
      {isLoading ? (
        <Skeleton className="h-[300px] w-full" />
      ) : !data.length ? (
        <EmptyState>No sales data in this range yet. Run a sync to pull reports from App Store Connect.</EmptyState>
      ) : (
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <Chart data={data} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} tickFormatter={tickFormat} minTickGap={24} />
              <YAxis yAxisId="units" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => fmtCompact(v)} width={40} hide={!units.length} />
              <YAxis yAxisId="views" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => fmtCompact(v)} width={40} hide={!views.length || units.length > 0} />
              <YAxis yAxisId="money" orientation="right" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => fmtMoney(v, prefs.currency, true)} width={56} hide={!showProceeds} />
              <Tooltip
                cursor={{ fill: "hsl(var(--accent))", opacity: 0.4 }}
                contentStyle={{ backgroundColor: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                labelStyle={{ color: "hsl(var(--foreground))", marginBottom: 4 }}
                labelFormatter={(d) => labelFormat(String(d))}
                formatter={(v: number, name: string) => [name === HISTORY_SERIES.proceeds ? fmtMoney(v, prefs.currency) : fmtNumber(v), name]}
              />
              {units.map((s) => renderSeries(s, "units"))}
              {views.map((s) => renderSeries(s, "views"))}
              {showProceeds && renderSeries("proceeds", "money")}
              {focusDay && <ReferenceLine x={focusDay} yAxisId="units" stroke="hsl(var(--foreground))" strokeDasharray="4 3" strokeOpacity={0.6} />}
            </Chart>
          </ResponsiveContainer>
        </div>
      )}
    </Section>
  )
}
