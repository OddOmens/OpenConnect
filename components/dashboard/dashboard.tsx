'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, SlidersHorizontal } from 'lucide-react'
import { AppFrame } from '@/components/nav/app-frame'
import { AppSelector, App } from '@/components/dashboard/app-selector'
import { KPICards, KPI_COLUMNS } from '@/components/dashboard/kpi-cards'
import dynamic from 'next/dynamic'
import type { SalesTerritory } from '@/components/dashboard/world-map'
import type { CoarseHistory, HistoryPoint } from '@/components/dashboard/history-chart'
import type { StoreData } from '@/components/dashboard/store-table'
import type { SubscriptionData } from '@/components/dashboard/subscription-panel'
import type { BreakdownData } from '@/components/dashboard/breakdowns'
import type { ReachData } from '@/components/dashboard/reach-panel'
import type { AppTotalsData } from '@/components/dashboard/apps-panel'
import { DayBar } from '@/components/dashboard/day-bar'
import { CustomizeBar, WidgetFrame } from '@/components/dashboard/customize-bar'
import { useDragList } from '@/components/dashboard/drag'
import { SyncStatusButton, useSyncStatus } from '@/components/dashboard/sync-status'
import type { ServerSettings } from '@/components/settings/settings-view'
import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { CURRENCIES, DEFAULT_PREFS, RANGES, RangeId, SECTIONS, SectionId, UiPrefs, monthRangeLabel } from '@/lib/prefs'
import { fmtDate, fmtNumber } from '@/lib/format'
import { Callout } from '@/components/ui/callout'
import { addDays, dayRange, daysBetween, pacificToday, rangeDay } from '@/lib/dates'
import { selectCls } from '@/components/ui/field'
import { cn } from '@/lib/utils'

// Charts, the map and the tables are loaded after the first paint, in parallel, so the page
// shows its numbers straight away instead of waiting for ~1 MB of chart and map code.
const panel = (h: number) => function PanelLoading() {
  return <Skeleton className="w-full rounded-lg" style={{ height: h }} />
}
const HistoryChart = dynamic(() => import('@/components/dashboard/history-chart').then((m) => m.HistoryChart), { ssr: false, loading: panel(420) })
const WorldMap = dynamic(() => import('@/components/dashboard/world-map').then((m) => m.WorldMap), { ssr: false, loading: panel(360) })
const TerritoryTable = dynamic(() => import('@/components/dashboard/territory-table').then((m) => m.TerritoryTable), { ssr: false, loading: panel(360) })
const StoreTable = dynamic(() => import('@/components/dashboard/store-table').then((m) => m.StoreTable), { ssr: false, loading: panel(420) })
const SubscriptionPanel = dynamic(() => import('@/components/dashboard/subscription-panel').then((m) => m.SubscriptionPanel), { ssr: false, loading: panel(300) })
const Breakdowns = dynamic(() => import('@/components/dashboard/breakdowns').then((m) => m.Breakdowns), { ssr: false, loading: panel(360) })
const AppsPanel = dynamic(() => import('@/components/dashboard/apps-panel').then((m) => m.AppsPanel), { ssr: false, loading: panel(300) })
const ReachPanel = dynamic(() => import('@/components/dashboard/reach-panel').then((m) => m.ReachPanel), { ssr: false, loading: panel(420) })
const ForecastPanel = dynamic(() => import('@/components/dashboard/forecast-panel').then((m) => m.ForecastPanel), { ssr: false, loading: panel(520) })
const FunnelPanel = dynamic(() => import('@/components/dashboard/funnel-panel').then((m) => m.FunnelPanel), { ssr: false, loading: panel(300) })
const ReviewsPanel = dynamic(() => import('@/components/dashboard/reviews-panel').then((m) => m.ReviewsPanel), { ssr: false, loading: panel(360) })

/** The range menu's "Pick a day…" entry; choosing it switches to a one-day range. */
const PICK_DAY = 'pick-day'

export interface DashboardData {
  range: { start?: string; end?: string }
  /** The day shown when the range is a single day (the history then covers the two weeks up to it). */
  day: string | null
  /** First and last day Apple has sent a daily report for. */
  daily: { first: string | null; last: string | null }
  /** First and last day with any sales data for the picked app(s), yearly and monthly rows included. */
  bounds: { first: string | null; last: string | null }
  totals: HistoryPoint & { proceeds: number; engagement_through?: string | null; first_time_engaged?: number; unconverted?: number }
  previous: (HistoryPoint & { proceeds: number }) | null
  history: HistoryPoint[]
  coarseHistory: CoarseHistory
  engagementPending: boolean
  territories: SalesTerritory[]
  breakdowns: BreakdownData
  subscriptions: SubscriptionData
  reach: ReachData
  apps: AppTotalsData
}

/** Everything the first render needs, read from the local database on the server. */
export interface InitialData {
  apps: App[]
  months: string[]
  settings: ServerSettings
  dash: DashboardData
  store: StoreData
}

export function Dashboard({ initial }: { initial: InitialData }) {
  const [apps, setApps] = useState<App[]>(initial.apps)
  const [months, setMonths] = useState<string[]>(initial.months)
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null)
  const [prefs, setPrefs] = useState<UiPrefs>(initial.settings.prefs ?? DEFAULT_PREFS)
  const [dash, setDash] = useState<DashboardData | null>(initial.dash)
  const [store, setStore] = useState<StoreData | null>(initial.store)
  const [loading, setLoading] = useState(false)
  const [reviewsKey, setReviewsKey] = useState(0)

  const loadApps = useCallback(async () => {
    const res = await fetch('/api/apps').catch(() => null)
    if (res?.ok) {
      const data = await res.json()
      setApps(data.apps || [])
      setMonths(data.months || [])
    }
  }, [])

  const loadStore = useCallback(async () => {
    const res = await fetch(`/api/store?app=${selectedAppId || 'all'}`).catch(() => null)
    if (res?.ok) setStore(await res.json())
  }, [selectedAppId])

  const dashQuery = `app=${selectedAppId || 'all'}&range=${prefs.range}&granularity=${prefs.granularity}&currency=${prefs.currency}&compare=${prefs.compareToPrevious ? 1 : 0}`
  const loadDashboard = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/dashboard?${dashQuery}`)
      if (res.ok) setDash(await res.json())
    } finally {
      setLoading(false)
    }
  }, [dashQuery])

  // The server rendered the first view's data; only fetch again when the view changes.
  const firstDash = useRef(true)
  useEffect(() => {
    if (firstDash.current) {
      firstDash.current = false
      return
    }
    loadDashboard()
  }, [loadDashboard])

  const firstStore = useRef(true)
  useEffect(() => {
    if (firstStore.current) {
      firstStore.current = false
      return
    }
    loadStore()
  }, [loadStore])

  // Persist preference changes (debounced) so they survive reloads and live in the data volume.
  // Only the changed fields are sent, so this tab can't overwrite settings saved elsewhere
  // (e.g. the marketing page's choices).
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const pendingPrefs = useRef<Partial<UiPrefs>>({})
  const updatePrefs = useCallback((patch: Partial<UiPrefs>) => {
    setPrefs((prev) => ({ ...prev, ...patch }))
    pendingPrefs.current = { ...pendingPrefs.current, ...patch }
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      const body = JSON.stringify({ prefs: pendingPrefs.current })
      pendingPrefs.current = {}
      fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }).catch(() => {})
    }, 400)
  }, [])

  const sync = useSyncStatus((job) => {
    loadApps()
    if (job === 'asc') {
      loadDashboard()
      setReviewsKey((k) => k + 1)
    } else {
      loadStore()
    }
  })

  const toggleApp = async (appleId: string) => {
    // A hidden app leaves the sidebar, so don't stay on it.
    if (appleId === selectedAppId && !apps.find((a) => a.apple_id === appleId)?.hidden) setSelectedAppId(null)
    await fetch('/api/apps', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apple_id: appleId }),
    })
    await loadApps()
    if (!selectedAppId) {
      loadDashboard()
      loadStore()
    }
  }

  // One-day ranges (Today, Yesterday, any day) get the day bar to step through days.
  const day = rangeDay(prefs.range)
  const dayInput = useRef<HTMLInputElement>(null)
  const pickRange = (value: string) => {
    if (value !== PICK_DAY) return updatePrefs({ range: value as UiPrefs['range'] })
    // Start from the latest day Apple has reported, then open the calendar to go anywhere else.
    const latest = dash?.daily?.last ?? addDays(pacificToday(), -1)
    updatePrefs({ range: dayRange(latest) as UiPrefs['range'] })
    setTimeout(() => {
      try {
        dayInput.current?.showPicker()
      } catch {
        dayInput.current?.focus()
      }
    }, 50)
  }

  const hide = (id: SectionId) => updatePrefs({ hiddenSections: [...prefs.hiddenSections, id] })
  const [editing, setEditing] = useState(false)

  // Days in the range Apple has reported so far, for the per-day averages: a range running up
  // to today counts only up to the latest daily report.
  const reportedDays = (() => {
    // All time has no range of its own: it runs from the first day with data to the last.
    const start = dash?.range?.start ?? dash?.bounds?.first ?? undefined
    const end = dash?.range?.end ?? dash?.bounds?.last ?? undefined
    if (!start || !end) return 1
    const last = dash?.daily?.last && dash.daily.last < end ? dash.daily.last : end
    return Math.max(1, daysBetween(start, last < start ? start : last).length)
  })()

  const permissionError = sync.status?.coverage.reports.find((r) => r.error > 0 && /HTTP 40[13]/.test(r.lastError || ''))

  const renderSection = (id: SectionId) => {
    switch (id) {
      case 'kpis':
        return loading && !dash ? (
          <div className={`grid grid-cols-2 gap-3 sm:grid-cols-3 ${KPI_COLUMNS[prefs.kpiColumns] ?? KPI_COLUMNS[4]}`}>
            {Array.from({ length: prefs.kpiColumns }).map((_, i) => <Skeleton key={i} className="h-[104px] rounded-lg" />)}
          </div>
        ) : (
          <KPICards
            data={{
              totals: dash?.totals ?? null,
              previous: dash?.previous ?? null,
              days: reportedDays,
              activeSubs: dash?.subscriptions.active?.total ?? null,
              engagementPending: !!dash?.engagementPending,
              store: store?.summary ?? null,
              reach: dash?.reach ? (selectedAppId ? dash.reach.apps[selectedAppId] ?? { count: 0, newInRange: 0 } : dash.reach.all) : null,
              reachTotal: dash?.reach?.total ?? 175,
            }}
            currency={prefs.currency}
            hidden={prefs.hiddenKpis}
            order={prefs.kpiOrder}
            columns={prefs.kpiColumns}
            onHide={(k) => updatePrefs({ hiddenKpis: [...prefs.hiddenKpis, k] })}
            editing={editing}
            onOrder={(kpiOrder) => updatePrefs({ kpiOrder })}
            onShow={(k) => updatePrefs({ hiddenKpis: prefs.hiddenKpis.filter((x) => x !== k) })}
          />
        )
      case 'history':
        return (
          <HistoryChart
            data={dash?.history || []}
            isLoading={loading && !dash}
            coarseHistory={dash?.coarseHistory ?? null}
            prefs={prefs}
            onPrefs={updatePrefs}
            focusDay={dash?.day ?? null}
            onHide={() => hide('history')}
          />
        )
      case 'funnel':
        return (
          <FunnelPanel
            totals={dash?.totals ?? null}
            previous={dash?.previous ?? null}
            engagementPending={!!dash?.engagementPending}
            apps={apps}
            appTotals={dash?.apps ?? null}
            selectedAppId={selectedAppId}
            onSelectApp={setSelectedAppId}
            currency={prefs.currency}
            onHide={() => hide('funnel')}
          />
        )
      case 'apps':
        return (
          <AppsPanel
            data={dash?.apps ?? null}
            apps={apps}
            selectedAppId={selectedAppId}
            onSelectApp={setSelectedAppId}
            day={dash?.day ?? null}
            currency={prefs.currency}
            hiddenColumns={prefs.hiddenAppColumns}
            onColumns={(hiddenAppColumns) => updatePrefs({ hiddenAppColumns })}
            onHide={() => hide('apps')}
          />
        )
      case 'forecast':
        return (
          <ForecastPanel
            key={selectedAppId ?? 'all'}
            appId={selectedAppId}
            currency={prefs.currency}
            prefs={prefs.forecast}
            onPrefs={(forecast) => updatePrefs({ forecast })}
            refreshKey={reviewsKey}
            onHide={() => hide('forecast')}
          />
        )
      case 'map':
        return (
          <WorldMap
            sales={dash?.territories || []}
            store={store?.countries || []}
            metric={prefs.mapMetric}
            currency={prefs.currency}
            onMetric={(mapMetric) => updatePrefs({ mapMetric })}
            hidden={prefs.hiddenMapItems}
            onHide={() => hide('map')}
          />
        )
      case 'reach':
        return (
          <ReachPanel
            data={dash?.reach ?? null}
            apps={apps}
            selectedAppId={selectedAppId}
            onSelectApp={setSelectedAppId}
            range={dash?.range ?? {}}
            hidden={prefs.hiddenReachItems}
            onHide={() => hide('reach')}
          />
        )
      case 'territories':
        return (
          <TerritoryTable
            territories={dash?.territories || []}
            currency={prefs.currency}
            hiddenColumns={prefs.hiddenTerritoryColumns}
            onColumns={(hiddenTerritoryColumns) => updatePrefs({ hiddenTerritoryColumns })}
            onHide={() => hide('territories')}
          />
        )
      case 'store':
        return (
          <StoreTable
            data={store}
            apps={apps}
            selectedAppId={selectedAppId}
            hiddenColumns={prefs.hiddenStoreColumns}
            onColumns={(hiddenStoreColumns) => updatePrefs({ hiddenStoreColumns })}
            onHide={() => hide('store')}
            onRefresh={() => sync.start('store')}
            refreshing={!!sync.status?.jobs.store.running}
          />
        )
      case 'subscriptions':
        return <SubscriptionPanel data={dash?.subscriptions ?? null} currency={prefs.currency} hidden={prefs.hiddenSubscriptionItems} onHide={() => hide('subscriptions')} />
      case 'breakdowns':
        return <Breakdowns data={dash?.breakdowns ?? null} currency={prefs.currency} hidden={prefs.hiddenBreakdowns} onHide={() => hide('breakdowns')} />
      case 'reviews':
        return <ReviewsPanel appId={selectedAppId} apps={apps} refreshKey={reviewsKey} onHide={() => hide('reviews')} />
    }
  }

  const visible = prefs.sectionOrder.filter((s) => !prefs.hiddenSections.includes(s))
  // Moving among the visible sections; hidden ones keep their places in the order.
  const reorder = (next: SectionId[]) => {
    let i = 0
    updatePrefs({ sectionOrder: prefs.sectionOrder.map((s) => (prefs.hiddenSections.includes(s) ? s : next[i++])) })
  }
  const sectionDrag = useDragList(visible, reorder)
  const moveSection = (id: SectionId, delta: number) => {
    const at = visible.indexOf(id)
    const to = visible[at + delta]
    if (!to) return
    const next = [...visible]
    ;[next[at], next[at + delta]] = [to, id]
    reorder(next)
  }
  // Pair adjacent half-width sections; a half-width section without a partner spans the full row.
  const spans = new Map<SectionId, 1 | 2>()
  for (let i = 0; i < visible.length; i++) {
    const s = visible[i]
    const half = (id: SectionId | undefined) => !!id && prefs.sectionWidths[id] === 'half'
    if (half(s) && half(visible[i + 1]) && !spans.has(s)) {
      spans.set(s, 1)
      spans.set(visible[i + 1], 1)
      i++
    } else if (!spans.has(s)) spans.set(s, 2)
  }

  const appSelector = (variant: 'side' | 'inline') => (
    <AppSelector variant={variant} apps={apps} selectedAppId={selectedAppId} onSelect={setSelectedAppId} onToggleVisibility={toggleApp} />
  )
  const selectedApp = apps.find((a) => a.apple_id === selectedAppId)

  return (
    <AppFrame
      active="dashboard"
      title={selectedApp ? `Dashboard · ${selectedApp.name.split(':')[0]}` : 'Dashboard'}
      description={
        dash?.range.start && !day ? `${selectedApp ? '' : 'All apps · '}${fmtDate(dash.range.start)} – ${fmtDate(dash.range.end)}` : selectedApp ? undefined : 'All apps'
      }
      sidebar={appSelector('side')}
      actions={
        <>
          <select value={prefs.range} onChange={(e) => pickRange(e.target.value)} className={selectCls} aria-label="Date range">
            {(Object.keys(RANGES) as RangeId[]).map((r) => <option key={r} value={r}>{RANGES[r]}</option>)}
            {prefs.range.startsWith('d:') && day ? (
              <option value={prefs.range}>{fmtDate(day)}</option>
            ) : (
              <option value={PICK_DAY}>Pick a day…</option>
            )}
            {months.length > 0 && (
              <optgroup label="Month">
                {months.map((m) => <option key={m} value={`m:${m}`}>{monthRangeLabel(m)}</option>)}
              </optgroup>
            )}
          </select>
          <select value={prefs.currency} onChange={(e) => updatePrefs({ currency: e.target.value })} className={`${selectCls} hidden sm:block`} aria-label="Currency">
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <SyncStatusButton sync={sync} />
          <Button variant={editing ? 'default' : 'outline'} onClick={() => setEditing((e) => !e)} aria-pressed={editing} title="Choose, move and size the dashboard’s sections and metrics">
            {editing ? <Check className="h-4 w-4" /> : <SlidersHorizontal className="h-4 w-4" />}
            <span className="hidden sm:inline">{editing ? 'Done' : 'Customize'}</span>
          </Button>
        </>
      }
    >
      <div className="mb-6 md:hidden">{appSelector('inline')}</div>
      <main className="min-w-0 space-y-6">
        {day && <DayBar ref={dayInput} day={day} daily={dash?.daily ?? null} onDay={(d) => updatePrefs({ range: dayRange(d) as UiPrefs['range'] })} />}

        {permissionError && (
          <Callout title="Sales data can't be downloaded with this API key">
            Apple says: “{permissionError.lastError?.split(' (HTTP')[0]}”. Create a Team Key with the <b>Sales</b> role in App Store Connect →
            Users and Access → Integrations, enter it in Settings, then sync again. Ratings, rankings and reviews work without it.
          </Callout>
        )}
        {dash?.coarseHistory?.uncounted && !day && (
          <Callout tone="info" title={`${fmtDate(dash.coarseHistory.uncounted.start, { month: 'short', day: 'numeric', year: 'numeric' })} – ${fmtDate(dash.coarseHistory.uncounted.end, { month: 'short', day: 'numeric', year: 'numeric' })} isn't counted`}>
            Apple keeps those days only inside a monthly or yearly total, which can&apos;t be split at the start of this range.
            Pick that month, or All time, to include them.
          </Callout>
        )}
        {!!dash?.totals?.unconverted && (
          <Callout title="Some proceeds are left out">
            {fmtNumber(dash.totals.unconverted)} sales rows are in a currency without an exchange rate yet, so they aren&apos;t in Proceeds.
            Rates come with the next sync.
          </Callout>
        )}

        {editing && (
          <CustomizeBar
            prefs={prefs}
            onPrefs={updatePrefs}
            onReset={() =>
              // Only the layout; theme, defaults and marketing choices stay.
              updatePrefs({
                sectionOrder: DEFAULT_PREFS.sectionOrder, hiddenSections: DEFAULT_PREFS.hiddenSections, sectionWidths: DEFAULT_PREFS.sectionWidths,
                kpiOrder: DEFAULT_PREFS.kpiOrder, hiddenKpis: DEFAULT_PREFS.hiddenKpis, kpiColumns: DEFAULT_PREFS.kpiColumns,
              })
            }
            onDone={() => setEditing(false)}
          />
        )}

        <div className="grid gap-6 xl:grid-cols-2">
          {visible.map((id, i) => {
            const { className, ...target } = sectionDrag.target(id)
            return (
              <div key={id} {...(editing ? target : {})} className={cn(spans.get(id) === 1 ? 'min-w-0' : 'min-w-0 xl:col-span-2', editing && cn('rounded-xl', className))}>
                {editing ? (
                  <WidgetFrame
                    id={id}
                    index={i}
                    count={visible.length}
                    width={prefs.sectionWidths[id] ?? 'full'}
                    onWidth={(w) => updatePrefs({ sectionWidths: { ...prefs.sectionWidths, [id]: w } })}
                    onMove={(d) => moveSection(id, d)}
                    onHide={() => hide(id)}
                    handle={sectionDrag.handle(id)}
                  >
                    {renderSection(id)}
                  </WidgetFrame>
                ) : (
                  renderSection(id)
                )}
              </div>
            )
          })}
        </div>

        {prefs.hiddenSections.length > 0 && !editing && (
          <p className="text-center text-xs text-muted-foreground">
            Hidden: {prefs.hiddenSections.map((s) => SECTIONS[s]).join(', ')} ·{' '}
            <button className="underline underline-offset-2 hover:text-foreground" onClick={() => updatePrefs({ hiddenSections: [] })}>
              Show all
            </button>
          </p>
        )}
      </main>
    </AppFrame>
  )
}
