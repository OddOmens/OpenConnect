"use client"

import * as React from "react"
import { ChevronDown, ChevronUp } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Segmented, Toggle } from "@/components/dashboard/section"
import type { App } from "@/components/dashboard/app-selector"
import type { RemovedApp } from "@/lib/queries"
import { Panel } from "./panel"
import {
  APP_COLUMNS, BREAKDOWN_TABS, DEFAULT_PREFS, KPI_FORMULAS, REACH_ITEMS, HISTORY_SERIES, KPIS, MAP_ITEMS, SECTIONS, STORE_COLUMNS, SUBSCRIPTION_ITEMS, TERRITORY_COLUMNS,
  AppColumn, BreakdownTab, HistorySeries, ReachItem, KpiId, MapItem, SectionId, SectionWidth, StoreColumn, SubscriptionItem, TerritoryColumn, UiPrefs,
} from "@/lib/prefs"
import { ConfirmButton } from "@/components/ui/confirm-button"
import { inputCls } from "@/components/ui/field"

function toggleIn<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item]
}

interface Props {
  prefs: UiPrefs
  onPrefs: (p: Partial<UiPrefs>) => void
  apps: App[]
  onToggleApp: (id: string) => void
  removed: RemovedApp[]
  onRemoveApp: (id: string) => void
  onRestoreApp: (id: string) => void
}

function moved<T>(list: T[], item: T, delta: number): T[] | null {
  const order = [...list]
  const i = order.indexOf(item)
  const j = i + delta
  if (i < 0 || j < 0 || j >= order.length) return null
  ;[order[i], order[j]] = [order[j], order[i]]
  return order
}

/**
 * Everything about what the dashboard shows and where: apps, layout, sections, metrics,
 * columns and the parts inside each section. Changes save as you make them.
 */
export function CustomizeSettings({ prefs, onPrefs, apps, onToggleApp, removed, onRemoveApp, onRestoreApp }: Props) {
  const move = (id: SectionId, delta: number) => {
    const order = moved(prefs.sectionOrder, id, delta)
    if (order) onPrefs({ sectionOrder: order })
  }
  const moveKpi = (id: KpiId, delta: number) => {
    const order = moved(prefs.kpiOrder, id, delta)
    if (order) onPrefs({ kpiOrder: order })
  }
  const width = (id: SectionId): SectionWidth => prefs.sectionWidths[id] ?? "full"
  const arrows = (label: string, i: number, count: number, onMove: (delta: number) => void) => (
    <>
      <button onClick={() => onMove(-1)} disabled={i === 0} className="rounded p-1 text-muted-foreground hover:bg-accent disabled:opacity-30" aria-label={`Move ${label} up`}>
        <ChevronUp className="h-4 w-4" />
      </button>
      <button onClick={() => onMove(1)} disabled={i === count - 1} className="rounded p-1 text-muted-foreground hover:bg-accent disabled:opacity-30" aria-label={`Move ${label} down`}>
        <ChevronDown className="h-4 w-4" />
      </button>
    </>
  )

  return (
    <>
      <Panel title="Apps" description="Hidden apps are left out of the app list and of All Apps totals. Remove an app you deleted in App Store Connect: all its data goes, and syncs leave it out from then on.">
        <div className="divide-y divide-border rounded-md border border-border">
          {apps.map((app) => (
            <div key={app.apple_id} className="flex items-center gap-3 px-3 py-2">
              <Switch checked={!app.hidden} onCheckedChange={() => onToggleApp(app.apple_id)} aria-label={`Show ${app.name}`} />
              {app.icon_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={app.icon_url} alt="" className="h-6 w-6 shrink-0 rounded-md" />
              ) : (
                <div className="h-6 w-6 shrink-0 rounded-md bg-muted" />
              )}
              <span className={`min-w-0 flex-1 truncate text-sm ${app.hidden ? "text-muted-foreground" : ""}`}>{app.name}</span>
              <ConfirmButton
                variant="ghost" size="xs" destructive
                question={`Remove ${app.name} and all its data?`} confirmLabel="Remove"
                onConfirm={() => onRemoveApp(app.apple_id)}
              >
                Remove
              </ConfirmButton>
            </div>
          ))}
          {!apps.length && <div className="px-3 py-2 text-xs text-muted-foreground">Apps appear after the first sync.</div>}
        </div>
        {removed.length > 0 && (
          <div className="space-y-2">
            <div>
              <div className="text-sm font-medium">Removed apps</div>
              <div className="text-xs text-muted-foreground">Syncs leave these out. Restore one and the next sync adds it again; its older sales come back with a full re-sync (Settings → Sync).</div>
            </div>
            <div className="divide-y divide-border rounded-md border border-border">
              {removed.map((app) => (
                <div key={app.apple_id} className="flex items-center gap-3 px-3 py-2">
                  {app.icon_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={app.icon_url} alt="" className="h-6 w-6 shrink-0 rounded-md opacity-60" />
                  ) : (
                    <div className="h-6 w-6 shrink-0 rounded-md bg-muted" />
                  )}
                  <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{app.name || app.apple_id}</span>
                  <Button variant="outline" size="xs" onClick={() => onRestoreApp(app.apple_id)}>Restore</Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </Panel>

      <Panel title="Layout" description="Where things sit on the dashboard.">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">Key metrics per row</span>
            <select value={prefs.kpiColumns} onChange={(e) => onPrefs({ kpiColumns: Number(e.target.value) as UiPrefs["kpiColumns"] })} className={inputCls}>
              {[3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        </div>
        <div className="space-y-2">
          <div>
            <div className="text-sm font-medium">Sections</div>
            <div className="text-xs text-muted-foreground">Show, order and size each section. Two half-width sections next to each other share a row on wide screens.</div>
          </div>
          <div className="divide-y divide-border rounded-md border border-border">
            {prefs.sectionOrder.map((id, i) => (
              <div key={id} className="flex items-center gap-3 px-3 py-2">
                <Switch checked={!prefs.hiddenSections.includes(id)} onCheckedChange={() => onPrefs({ hiddenSections: toggleIn(prefs.hiddenSections, id) })} />
                <span className="flex-1 text-sm">{SECTIONS[id]}</span>
                {id !== "kpis" && (
                  <Segmented
                    value={width(id)}
                    onChange={(w) => onPrefs({ sectionWidths: { ...prefs.sectionWidths, [id]: w } })}
                    options={[
                      { value: "full", label: "Full" },
                      { value: "half", label: "Half" },
                    ]}
                  />
                )}
                {arrows(SECTIONS[id], i, prefs.sectionOrder.length, (d) => move(id, d))}
              </div>
            ))}
          </div>
        </div>
      </Panel>

      <Panel title="Key metrics" description="The cards across the top of the dashboard, in this order. You can also drag them around on the dashboard: Customize.">
        <div className="divide-y divide-border rounded-md border border-border">
          {prefs.kpiOrder.map((id, i) => (
            <div key={id} className="flex items-center gap-3 px-3 py-1.5">
              <Switch checked={!prefs.hiddenKpis.includes(id)} onCheckedChange={() => onPrefs({ hiddenKpis: toggleIn(prefs.hiddenKpis, id) })} />
              <span className="flex min-w-0 flex-1 flex-col text-sm">
                {KPIS[id]}
                {KPI_FORMULAS[id] && <span className="truncate text-xs text-muted-foreground">{KPI_FORMULAS[id]}</span>}
              </span>
              {arrows(KPIS[id], i, prefs.kpiOrder.length, (d) => moveKpi(id, d))}
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Inside each section" description="Switch off any series, column or part you don’t want to see.">
        <Detail title="History chart series">
          <Chips<HistorySeries> all={HISTORY_SERIES} hidden={prefs.hiddenHistorySeries} onChange={(hiddenHistorySeries) => onPrefs({ hiddenHistorySeries })} />
        </Detail>
        <Detail title="World Map">
          <Chips<MapItem> all={MAP_ITEMS} hidden={prefs.hiddenMapItems} onChange={(hiddenMapItems) => onPrefs({ hiddenMapItems })} />
        </Detail>
        <Detail title="Global Reach">
          <Chips<ReachItem> all={REACH_ITEMS} hidden={prefs.hiddenReachItems} onChange={(hiddenReachItems) => onPrefs({ hiddenReachItems })} />
        </Detail>
        <Detail title="Breakdowns">
          <Chips<BreakdownTab> all={BREAKDOWN_TABS} hidden={prefs.hiddenBreakdowns} onChange={(hiddenBreakdowns) => onPrefs({ hiddenBreakdowns })} />
        </Detail>
        <Detail title="Ratings & Rankings columns">
          <Chips<StoreColumn> all={STORE_COLUMNS} hidden={prefs.hiddenStoreColumns} onChange={(hiddenStoreColumns) => onPrefs({ hiddenStoreColumns })} />
        </Detail>
        <Detail title="Apps columns">
          <Chips<AppColumn> all={APP_COLUMNS} hidden={prefs.hiddenAppColumns} onChange={(hiddenAppColumns) => onPrefs({ hiddenAppColumns })} />
        </Detail>
        <Detail title="Territory columns">
          <Chips<TerritoryColumn> all={TERRITORY_COLUMNS} hidden={prefs.hiddenTerritoryColumns} onChange={(hiddenTerritoryColumns) => onPrefs({ hiddenTerritoryColumns })} />
        </Detail>
        <Detail title="Subscriptions">
          <Chips<SubscriptionItem> all={SUBSCRIPTION_ITEMS} hidden={prefs.hiddenSubscriptionItems} onChange={(hiddenSubscriptionItems) => onPrefs({ hiddenSubscriptionItems })} />
        </Detail>
      </Panel>

      <div className="flex justify-end">
        <ConfirmButton
          variant="ghost"
          size="sm"
          question="Put the dashboard layout back to the defaults?"
          confirmLabel="Reset layout"
          onConfirm={() =>
            // Only what this section controls; theme, defaults and marketing choices stay.
            onPrefs({ ...DEFAULT_PREFS, share: prefs.share, marketing: prefs.marketing, theme: prefs.theme, currency: prefs.currency, range: prefs.range, compareToPrevious: prefs.compareToPrevious })
          }
        >
          Reset layout to defaults
        </ConfirmButton>
      </div>
    </>
  )
}

function Detail({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="text-sm font-medium">{title}</div>
      {children}
    </div>
  )
}

function Chips<K extends string>({ all, hidden, onChange }: { all: Record<K, string>; hidden: K[]; onChange: (h: K[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {(Object.keys(all) as K[]).map((k) => (
        <Toggle key={k} active={!hidden.includes(k)} onClick={() => onChange(toggleIn(hidden, k))}>
          {all[k]}
        </Toggle>
      ))}
    </div>
  )
}
