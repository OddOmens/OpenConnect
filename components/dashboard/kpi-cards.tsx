"use client"

import * as React from "react"
import {
  MapPinned, Download, RefreshCw, ArrowUpCircle, ShoppingBag, DollarSign, Eye, MousePointerClick, Users, Star, MessageSquare, Globe, Trophy, X,
  Percent, Target, Coins, Repeat, CalendarDays, Wallet, GripVertical, Plus, ShoppingCart,
} from "lucide-react"
import { KPI_FORMULAS, KPI_GROUPS, KPIS, KpiId } from "@/lib/prefs"
import { fmtMoney, fmtNumber, fmtRating, pctChange } from "@/lib/format"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useDragList } from "./drag"
import { cn } from "@/lib/utils"

type Totals = {
  first_time: number; redownloads: number; updates: number; iap: number; proceeds: number; impressions: number; page_views: number
  /** Last day Apple's analytics cover when they end before its sales reports do (see lib/queries.ts). */
  engagement_through?: string | null
  /** First-time downloads up to that day: what the rates divide. */
  first_time_engaged?: number
}

export interface KpiData {
  totals: Totals | null
  previous: Totals | null
  /** Days in the range Apple has reported so far, for the per-day averages. */
  days: number
  activeSubs: number | null
  engagementPending: boolean
  reach: { count: number; newInRange: number } | null
  reachTotal: number
  store: { rating: number | null; rating_count: number; storefronts: number; best_rank: number | null } | null
}

const ICONS: Record<KpiId, React.ElementType> = {
  downloads: Download,
  redownloads: RefreshCw,
  updates: ArrowUpCircle,
  iap: ShoppingBag,
  proceeds: DollarSign,
  impressions: Eye,
  pageViews: MousePointerClick,
  activeSubs: Users,
  rating: Star,
  ratingCount: MessageSquare,
  countries: Globe,
  reach: MapPinned,
  bestRank: Trophy,
  conversion: Target,
  pageViewRate: Percent,
  impressionConversion: Percent,
  proceedsPerDownload: Coins,
  purchasesPerDownload: ShoppingCart,
  redownloadShare: Repeat,
  downloadsPerDay: CalendarDays,
  proceedsPerDay: Wallet,
}

/** a ÷ b, or null when there's nothing to divide by. */
export const ratio = (a: number | undefined, b: number | undefined) => (a != null && b ? a / b : null)

/** A share as a percentage, with more decimals when it's small: 0.042 → "4.2%", 0.0031 → "0.31%". */
export function fmtPct(r: number | null): string {
  if (r == null || !Number.isFinite(r)) return "—"
  const pct = r * 100
  return `${pct.toFixed(pct < 1 ? 2 : pct < 10 ? 1 : 0)}%`
}

interface Value {
  value: string
  /** Change against the previous period: a % for amounts, percentage points for rates. */
  change?: number | null
  unit?: "%" | "pts"
  /** Up from zero, where a % change doesn't exist. */
  delta?: string
  up?: string
  hint?: string
}

interface KPICardsProps {
  data: KpiData
  currency: string
  hidden: KpiId[]
  order: KpiId[]
  columns: 3 | 4 | 5 | 6
  onHide: (id: KpiId) => void
  /** Customizing: tiles can be dragged into a new order, and hidden ones added back. */
  editing?: boolean
  onOrder?: (order: KpiId[]) => void
  onShow?: (id: KpiId) => void
}

// Literal class names so Tailwind keeps them.
export const KPI_COLUMNS = { 3: "lg:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-5", 6: "lg:grid-cols-6" } as const

export function kpiValues(data: KpiData, currency: string): Record<KpiId, Value> {
  const t = data.totals
  const p = data.previous
  const money = (n: number | null | undefined) => (n == null ? "—" : fmtMoney(n, currency))
  // Per-download amounts can be fractions of a cent's worth: $0.004 rather than $0.00.
  const fine = (n: number | null | undefined) => (n == null ? "—" : n > 0 && n < 0.1 ? fmtMoneyFine(n, currency) : fmtMoney(n, currency))
  // A % change from 0 doesn't exist: show the increase itself instead ("+12 from 0").
  const vs = (now: number | undefined, before: number | undefined, fmt: (n: number) => string = fmtNumber): Pick<Value, "change" | "delta"> => {
    if (now == null) return { change: null }
    const change = pctChange(now, before)
    return change == null && before === 0 && now > 0 ? { change, delta: fmt(now) } : { change }
  }
  // Rates move in percentage points: 2.1% → 2.5% is "▲ 0.4 pts", not "▲ 19%".
  // Analytics that end before the sales reports do: the figures stop at that day, so they're
  // labelled with it and not compared against a full previous period.
  const through = t?.engagement_through ? `Through ${fmtShortDay(t.engagement_through)}` : null
  const rate = (now: number | null, before: number | null, needsEngagement = false): Value => {
    if (needsEngagement && data.engagementPending) return { value: "—", hint: "Apple is preparing (1–2 days)" }
    if (needsEngagement && through) return { value: fmtPct(now), hint: through }
    return { value: fmtPct(now), change: now != null && before != null ? (now - before) * 100 : null, unit: "pts" }
  }
  const engagement = (now: number | undefined, before: number | undefined): Value =>
    data.engagementPending
      ? { value: "—", hint: "Apple is preparing (1–2 days)" }
      : through
        ? { value: fmtNumber(now), hint: through }
        : { value: fmtNumber(now), ...vs(now, before) }
  // Downloads to divide by impressions or page views: only the days the analytics cover.
  const engaged = (x: Totals | null) => (x ? x.first_time_engaged ?? x.first_time : undefined)
  const per = (now: number | null, before: number | null, fmt: (n: number | null) => string): Value =>
    now == null ? { value: "—" } : { value: fmt(now), change: before ? ((now - before) / before) * 100 : null }
  const days = Math.max(1, data.days)
  const all = (x: Totals | null) => (x ? x.first_time + x.redownloads : undefined)

  return {
    downloads: { value: fmtNumber(t?.first_time), ...vs(t?.first_time, p?.first_time) },
    redownloads: { value: fmtNumber(t?.redownloads), ...vs(t?.redownloads, p?.redownloads) },
    updates: { value: fmtNumber(t?.updates), ...vs(t?.updates, p?.updates) },
    iap: { value: fmtNumber(t?.iap), ...vs(t?.iap, p?.iap) },
    proceeds: { value: money(t?.proceeds), ...vs(t?.proceeds, p?.proceeds, (n) => fmtMoney(n, currency)) },
    impressions: engagement(t?.impressions, p?.impressions),
    pageViews: engagement(t?.page_views, p?.page_views),
    activeSubs: { value: data.activeSubs == null ? "—" : fmtNumber(data.activeSubs), hint: "Latest snapshot" },
    rating: { value: fmtRating(data.store?.rating), hint: "Weighted, all storefronts" },
    ratingCount: { value: fmtNumber(data.store?.rating_count), hint: "All storefronts" },
    countries: { value: data.store ? `${data.store.storefronts}` : "—", hint: "of 175" },
    reach: data.reach
      ? data.reach.newInRange > 0
        ? { value: `${data.reach.count} of ${data.reachTotal}`, up: `${data.reach.newInRange} new this period` }
        : { value: `${data.reach.count} of ${data.reachTotal}`, hint: "Storefronts with downloads" }
      : { value: "—" },
    bestRank: { value: data.store?.best_rank ? `#${data.store.best_rank}` : "—", hint: "Any chart, any country" },
    conversion: rate(ratio(engaged(t), t?.page_views), ratio(engaged(p), p?.page_views), true),
    pageViewRate: rate(ratio(t?.page_views, t?.impressions), ratio(p?.page_views, p?.impressions), true),
    impressionConversion: rate(ratio(engaged(t), t?.impressions), ratio(engaged(p), p?.impressions), true),
    proceedsPerDownload: per(ratio(t?.proceeds, t?.first_time), ratio(p?.proceeds, p?.first_time), fine),
    purchasesPerDownload: per(ratio(t?.iap, t?.first_time), ratio(p?.iap, p?.first_time), (n) => (n == null ? "—" : n.toFixed(n < 10 ? 2 : 1))),
    redownloadShare: rate(ratio(t?.redownloads, all(t)), ratio(p?.redownloads, all(p))),
    // The previous period covers as many reported days as this one (lib/queries.ts
    // comparisonRange), so the averages change as the totals do.
    downloadsPerDay: t ? { value: (t.first_time / days).toFixed(t.first_time / days < 10 ? 1 : 0), ...vs(t.first_time, p?.first_time) } : { value: "—" },
    proceedsPerDay: t ? { value: money(t.proceeds / days), ...vs(t.proceeds, p?.proceeds) } : { value: "—" },
  }
}

/** "2026-12-18" → "Dec 18". */
function fmtShortDay(d: string): string {
  return new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
}

/** Money with up to three significant digits after the point, for small per-unit amounts. */
export function fmtMoneyFine(n: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumSignificantDigits: 2 }).format(n)
  } catch {
    return `${n.toPrecision(2)} ${currency}`
  }
}

/** One stat tile, as on Coffer's monitor: the name and an icon, the figure, and how it moved. */
function Tile({ id, v, editing, onHide, drag }: { id: KpiId; v: Value; editing?: boolean; onHide: () => void; drag?: React.HTMLAttributes<HTMLDivElement> }) {
  const Icon = ICONS[id]
  const formula = KPI_FORMULAS[id]
  return (
    <div
      {...drag}
      title={formula}
      className={cn(
        "group relative rounded-xl border border-border bg-card p-4",
        editing && "cursor-grab border-dashed active:cursor-grabbing",
        drag?.className
      )}
    >
      <div className="flex items-center justify-between gap-2 text-[0.8125rem] text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1">
          {editing && <GripVertical className="-ml-1 h-3.5 w-3.5 shrink-0" />}
          <span className="truncate">{KPIS[id]}</span>
        </span>
        {editing ? (
          <button onClick={onHide} title="Hide this metric" aria-label={`Hide ${KPIS[id]}`} className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-muted hover:text-foreground">
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <span className="relative hidden h-6 w-6 shrink-0 place-items-center rounded-md bg-muted sm:grid">
            <Icon className="h-3.5 w-3.5" />
            {/* With a mouse, hovering turns the icon into a hide button; touch screens hide from Customize. */}
            <button
              onClick={onHide}
              title="Hide this metric"
              aria-label={`Hide ${KPIS[id]}`}
              className="absolute inset-0 hidden place-items-center rounded-md bg-muted opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:grid"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        )}
      </div>
      <div className="mt-2 truncate text-[1.75rem] font-medium leading-none tracking-tight tabular-nums">{v.value}</div>
      <div className="mt-2 h-4 truncate text-xs">
        {v.change != null && Number.isFinite(v.change) ? (
          <span className={cn("tabular-nums", v.change > 0 ? "text-emerald-600 dark:text-emerald-400" : v.change < 0 ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}>
            {v.change > 0 ? "▲" : v.change < 0 ? "▼" : "•"} {Math.abs(v.change).toFixed(v.unit === "pts" && Math.abs(v.change) < 1 ? 2 : 1)}
            {v.unit === "pts" ? " pts" : "%"}
            <span className="ml-1 text-muted-foreground">vs prev.</span>
          </span>
        ) : v.up ? (
          <span className="text-emerald-600 dark:text-emerald-400">▲ {v.up}</span>
        ) : v.delta != null ? (
          <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
            ▲ +{v.delta}
            <span className="ml-1 text-muted-foreground">from 0</span>
          </span>
        ) : (
          <span className="text-muted-foreground">{v.hint ?? formula}</span>
        )}
      </div>
    </div>
  )
}

export function KPICards({ data, currency, hidden, order, columns, onHide, editing, onOrder, onShow }: KPICardsProps) {
  const values = kpiValues(data, currency)
  const visible = order.filter((id) => id in KPIS && !hidden.includes(id))
  const drag = useDragList(visible, (next) => {
    // Hidden metrics keep their places among the visible ones.
    const rest = order.filter((id) => !visible.includes(id))
    onOrder?.([...next, ...rest])
  })
  const hiddenNow = (Object.keys(KPIS) as KpiId[]).filter((id) => hidden.includes(id))
  if (!visible.length && !editing) return null

  return (
    <div className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3", KPI_COLUMNS[columns] ?? KPI_COLUMNS[4])}>
      {visible.map((id) => (
        <Tile key={id} id={id} v={values[id]} editing={editing} onHide={() => onHide(id)} drag={editing ? drag.props(id) : undefined} />
      ))}
      {editing && hiddenNow.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex min-h-[104px] flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-sm text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground">
              <Plus className="h-4 w-4" />
              Add a metric
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-[60vh] w-64 overflow-y-auto">
            {KPI_GROUPS.map((g, i) => {
              const ids = g.ids.filter((id) => hiddenNow.includes(id))
              if (!ids.length) return null
              return (
                <React.Fragment key={g.label}>
                  {i > 0 && <DropdownMenuSeparator />}
                  <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">{g.label}</DropdownMenuLabel>
                  {ids.map((id) => {
                    const Icon = ICONS[id]
                    return (
                      <DropdownMenuItem key={id} onSelect={() => onShow?.(id)} className="gap-2">
                        <Icon className="h-4 w-4 text-muted-foreground" />
                        <span className="flex min-w-0 flex-col">
                          <span>{KPIS[id]}</span>
                          {KPI_FORMULAS[id] && <span className="text-xs text-muted-foreground">{KPI_FORMULAS[id]}</span>}
                        </span>
                      </DropdownMenuItem>
                    )
                  })}
                </React.Fragment>
              )
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}
