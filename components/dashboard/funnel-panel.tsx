"use client"

import * as React from "react"
import { ChevronRight } from "lucide-react"
import { Section, EmptyState } from "./section"
import type { App } from "./app-selector"
import type { AppTotalsData } from "./apps-panel"
import { fmtMoneyFine, fmtPct, ratio } from "./kpi-cards"
import { fmtMoney, fmtNumber } from "@/lib/format"
import { cn } from "@/lib/utils"

type Totals = { first_time: number; redownloads: number; updates: number; iap: number; proceeds: number; impressions: number; page_views: number; first_time_engaged?: number }

/** Downloads over the days Apple's analytics cover, to divide by impressions or page views. */
const engaged = (t: Totals | null | undefined) => (t ? t.first_time_engaged ?? t.first_time : undefined)

interface Props {
  totals: Totals | null
  previous: Totals | null
  engagementPending: boolean
  apps: App[]
  /** Each app's totals, for the comparison under All Apps. */
  appTotals: AppTotalsData | null
  selectedAppId: string | null
  onSelectApp: (id: string) => void
  currency: string
  onHide: () => void
}

// Below this many page views an app's conversion rate is mostly noise.
const FEW_VIEWS = 20

/** A change in percentage points, coloured. */
function Pts({ now, before }: { now: number | null; before: number | null }) {
  if (now == null || before == null) return null
  const d = (now - before) * 100
  return (
    <span className={cn("tabular-nums", d > 0 ? "text-emerald-600 dark:text-emerald-400" : d < 0 ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}>
      {d > 0 ? "▲" : d < 0 ? "▼" : "•"} {Math.abs(d).toFixed(Math.abs(d) < 1 ? 2 : 1)} pts
    </span>
  )
}

/**
 * Impressions → product page views → first-time downloads → in-app purchases, with the rate at
 * each step against the period before, a few figures worked out from them, and under All Apps
 * each app's conversion side by side.
 */
export function FunnelPanel({ totals: t, previous: p, engagementPending, apps, appTotals, selectedAppId, onSelectApp, currency, onHide }: Props) {
  const steps = t
    ? [
        { label: "Impressions", value: t.impressions, rate: null, before: null, of: "Seen in search, browse and elsewhere" },
        { label: "Product page views", value: t.page_views, rate: ratio(t.page_views, t.impressions), before: ratio(p?.page_views, p?.impressions), of: "of impressions" },
        { label: "First-time downloads", value: t.first_time, rate: ratio(engaged(t), t.page_views), before: ratio(engaged(p), p?.page_views), of: "of page views" },
        { label: "In-app purchases (incl. renewals)", value: t.iap, rate: ratio(t.iap, t.first_time), before: ratio(p?.iap, p?.first_time), of: "per download", count: true },
      ]
    : []
  const top = Math.max(1, t?.impressions ?? 1)
  const money = (n: number) => (n > 0 && n < 0.1 ? fmtMoneyFine(n, currency) : fmtMoney(n, currency))

  const figures = t
    ? [
        { label: "Impressions → downloads", value: fmtPct(ratio(engaged(t), t.impressions)), extra: <Pts now={ratio(engaged(t), t.impressions)} before={ratio(engaged(p), p?.impressions)} /> },
        { label: "Proceeds per download", value: t.first_time ? money(t.proceeds / t.first_time) : "—" },
        { label: "Proceeds per 1,000 impressions", value: t.impressions ? money((t.proceeds / t.impressions) * 1000) : "—" },
        { label: "Redownloads", value: fmtPct(ratio(t.redownloads, t.first_time + t.redownloads)), extra: <span className="text-muted-foreground">of all downloads</span> },
      ]
    : []

  const rows =
    !selectedAppId && appTotals
      ? apps
          .filter((a) => !a.hidden && (appTotals.current[a.apple_id]?.page_views ?? 0) > 0)
          .map((a) => {
            const c = appTotals.current[a.apple_id]
            const b = appTotals.previous?.[a.apple_id]
            return { app: a, views: c.page_views, downloads: c.first_time, rate: ratio(c.first_time, c.page_views), before: ratio(b?.first_time, b?.page_views) }
          })
          .sort((a, b) => Number(b.views >= FEW_VIEWS) - Number(a.views >= FEW_VIEWS) || (b.rate ?? 0) - (a.rate ?? 0))
      : []
  const best = Math.max(0.0001, ...rows.filter((r) => r.views >= FEW_VIEWS).map((r) => r.rate ?? 0))

  return (
    <Section title="Conversion" description="How people get from seeing the app to downloading it and buying in it, against the period before." onHide={onHide}>
      {!t ? (
        <EmptyState>No numbers for this range yet.</EmptyState>
      ) : engagementPending ? (
        <EmptyState>Apple is still preparing impressions and page views for this range (1–2 days), so the rates aren&apos;t ready yet.</EmptyState>
      ) : (
        <div className="space-y-5">
          <ol className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {steps.map((s, i) => (
              <li key={s.label} className="relative rounded-lg bg-muted/50 p-3.5">
                {i > 0 && <ChevronRight className="absolute -left-3 top-1/2 hidden h-4 w-4 -translate-y-1/2 text-muted-foreground lg:block" />}
                <div className="text-[0.8125rem] text-muted-foreground">{s.label}</div>
                <div className="mt-1.5 text-2xl font-medium leading-none tracking-tight tabular-nums">{fmtNumber(s.value)}</div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-background">
                  <div className="h-full rounded-full bg-tint" style={{ width: `${Math.max(1.5, Math.sqrt(s.value / top) * 100)}%` }} />
                </div>
                <div className="mt-2 flex flex-wrap items-baseline gap-x-1.5 text-xs">
                  {s.rate == null && i === 0 ? (
                    <span className="text-muted-foreground">{s.of}</span>
                  ) : (
                    <>
                      <span className="font-medium tabular-nums text-foreground">{s.count ? (s.rate == null ? "—" : s.rate.toFixed(2)) : fmtPct(s.rate)}</span>
                      <span className="text-muted-foreground">{s.of}</span>
                      {s.count ? null : <Pts now={s.rate} before={s.before} />}
                    </>
                  )}
                </div>
              </li>
            ))}
          </ol>

          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-t border-border pt-4 lg:grid-cols-4">
            {figures.map((f) => (
              <div key={f.label} className="min-w-0">
                <dt className="truncate text-xs text-muted-foreground">{f.label}</dt>
                <dd className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 text-sm">
                  <span className="font-medium tabular-nums">{f.value}</span>
                  {f.extra && <span className="text-xs">{f.extra}</span>}
                </dd>
              </div>
            ))}
          </dl>

          {rows.length > 1 && (
            <div className="border-t border-border pt-4">
              <div className="mb-2 text-xs font-medium text-muted-foreground">Conversion by app · page views → first-time downloads</div>
              <ul className="space-y-0.5">
                {rows.map((r) => (
                  <li key={r.app.apple_id}>
                    <button
                      onClick={() => onSelectApp(r.app.apple_id)}
                      title={`Open ${r.app.name}`}
                      className={cn("grid w-full grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-1.5 py-1 text-left text-sm hover:bg-accent/60", r.views < FEW_VIEWS && "text-muted-foreground")}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {r.app.icon_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={r.app.icon_url} alt="" loading="lazy" className="h-5 w-5 shrink-0 rounded-[6px] border border-border" />
                        ) : (
                          <span className="h-5 w-5 shrink-0 rounded-[6px] bg-muted" />
                        )}
                        <span className="truncate">{r.app.name.split(":")[0]}</span>
                      </span>
                      <span className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <span className={cn("block h-full rounded-full", r.views < FEW_VIEWS ? "bg-muted-foreground/40" : "bg-tint")} style={{ width: `${Math.min(100, ((r.rate ?? 0) / best) * 100)}%` }} />
                      </span>
                      <span className="flex items-baseline justify-end gap-2 whitespace-nowrap text-xs">
                        <span className="text-sm font-medium tabular-nums text-foreground">{fmtPct(r.rate)}</span>
                        <span className="hidden tabular-nums text-muted-foreground sm:inline">
                          {fmtNumber(r.downloads)} of {fmtNumber(r.views)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {rows.some((r) => r.views < FEW_VIEWS) && <p className="mt-2 text-xs text-muted-foreground">Greyed out: fewer than {FEW_VIEWS} page views, too few for a steady rate.</p>}
            </div>
          )}
        </div>
      )}
    </Section>
  )
}
