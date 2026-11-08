"use client"

import * as React from "react"
import { ChevronDown, EyeOff, LayoutGrid } from "lucide-react"
import { cn } from "@/lib/utils"
import { fmtCompact } from "@/lib/format"
import { SideGroup } from "@/components/nav/app-frame"

export type App = {
  apple_id: string
  name: string
  bundle_id: string
  hidden: boolean
  icon_url: string | null
  primary_genre_id: string | null
  primary_genre: string | null
  store_url: string | null
  total_downloads: number
  first_time_downloads: number
}

interface AppSelectorProps {
  apps: App[]
  selectedAppId: string | null
  onSelect: (id: string | null) => void
  onToggleVisibility: (id: string) => void
  /** The line under each name; downloads by default. */
  detail?: (app: App) => React.ReactNode
  allDetail?: React.ReactNode
  /** A short figure at the end of each row in the side bar; downloads by default. */
  badge?: (app: App) => React.ReactNode
  allBadge?: React.ReactNode
  /** "side": rows in the side bar (wider screens). "inline": a card that folds open (phones). */
  variant?: "side" | "inline"
}

function AppIcon({ app, small }: { app: App; small?: boolean }) {
  const size = small ? "h-6 w-6 rounded-[7px]" : "h-8 w-8 rounded-[9px]"
  return app.icon_url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={app.icon_url} alt="" loading="lazy" className={cn(size, "shrink-0 border border-border")} />
  ) : (
    <div className={cn(size, "shrink-0 bg-muted")} />
  )
}

const rowCls = (selected: boolean) =>
  cn(
    "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors",
    selected ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
  )

const sideRowCls = (selected: boolean) =>
  cn(
    "flex h-8 w-full items-center gap-2.5 rounded-md px-1 text-left text-sm transition-colors nav-collapsed:w-8 nav-collapsed:justify-center nav-collapsed:px-0",
    selected ? "bg-sidebar-accent font-medium text-foreground" : "text-foreground/80 hover:bg-sidebar-accent hover:text-foreground"
  )

/**
 * The app list. In the side bar, one row per app like Coffer's places; on phones, a card
 * showing the selected app that folds open. Hidden apps are left out entirely; they come back
 * from Settings → Customize.
 */
export function AppSelector({ variant = "inline", ...props }: AppSelectorProps) {
  return variant === "side" ? <SideList {...props} /> : <InlineList {...props} />
}

function SideList({ apps, selectedAppId, onSelect, onToggleVisibility, detail, allDetail, badge, allBadge }: AppSelectorProps) {
  const included = apps.filter((a) => !a.hidden)
  const allDownloads = included.reduce((n, a) => n + a.first_time_downloads, 0)
  const tip = (name: string, d: React.ReactNode) => (typeof d === "string" ? `${name} · ${d}` : name)
  return (
    <SideGroup label="Apps">
      <ul className="flex flex-col gap-px nav-collapsed:items-center">
        <li>
          <button onClick={() => onSelect(null)} className={sideRowCls(selectedAppId === null)} title={tip("All Apps", allDetail ?? `${fmtCompact(allDownloads)} downloads`)}>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border border-border bg-background">
              <LayoutGrid className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0 flex-1 truncate nav-collapsed:hidden">All Apps</span>
            <span className="shrink-0 pr-1 text-xs tabular-nums text-muted-foreground nav-collapsed:hidden">{allBadge ?? fmtCompact(allDownloads)}</span>
          </button>
        </li>
        {included.map((app) => (
          <li key={app.apple_id} className="group relative">
            <button
              onClick={() => onSelect(app.apple_id)}
              className={sideRowCls(selectedAppId === app.apple_id)}
              title={tip(app.name, detail ? detail(app) : `${fmtCompact(app.first_time_downloads)} downloads`)}
            >
              <AppIcon app={app} small />
              <span className="min-w-0 flex-1 truncate nav-collapsed:hidden">{app.name.split(":")[0]}</span>
              <span className="shrink-0 pr-1 text-xs tabular-nums text-muted-foreground group-hover:opacity-0 nav-collapsed:hidden">
                {badge ? badge(app) : fmtCompact(app.first_time_downloads)}
              </span>
            </button>
            <button
              onClick={() => onToggleVisibility(app.apple_id)}
              title="Hide app (show it again in Settings → Customize)"
              aria-label={`Hide ${app.name}`}
              className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-background hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 nav-collapsed:hidden"
            >
              <EyeOff className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>
    </SideGroup>
  )
}

function InlineList({ apps, selectedAppId, onSelect, onToggleVisibility, detail, allDetail }: AppSelectorProps) {
  const [open, setOpen] = React.useState(false)
  const included = apps.filter((a) => !a.hidden)
  const selected = apps.find((a) => a.apple_id === selectedAppId) || null
  const allDownloads = included.reduce((n, a) => n + a.first_time_downloads, 0)

  const select = (id: string | null) => {
    onSelect(id)
    setOpen(false)
  }

  const renderApp = (app: App) => (
    <li key={app.apple_id} className="group relative">
      <button onClick={() => select(app.apple_id)} className={cn(rowCls(selectedAppId === app.apple_id), "pr-9")}>
        <AppIcon app={app} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-medium text-foreground">{app.name.split(":")[0]}</span>
          <span className="truncate text-[11px] text-muted-foreground">{detail ? detail(app) : `${fmtCompact(app.first_time_downloads)} downloads`}</span>
        </span>
      </button>
      <button
        onClick={() => onToggleVisibility(app.apple_id)}
        title="Hide app (show it again in Settings → Customize)"
        aria-label={`Hide ${app.name}`}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground"
      >
        <EyeOff className="h-3.5 w-3.5" />
      </button>
    </li>
  )

  return (
    <nav aria-label="Apps" className="rounded-xl border border-border bg-card">
      {/* Narrow screens: show the current selection; the list folds out below it. */}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left"
      >
        {selected ? <AppIcon app={selected} /> : <LayoutGrid className="h-5 w-5 text-muted-foreground" />}
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{selected ? selected.name.split(":")[0] : "All Apps"}</span>
        <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>

      <div className={cn("border-t border-border p-1.5", !open && "hidden")}>
        <ul className="space-y-0.5">
          <li>
            <button onClick={() => select(null)} className={rowCls(selectedAppId === null)}>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-border bg-background">
                <LayoutGrid className="h-4 w-4" />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-sm font-medium text-foreground">All Apps</span>
                <span className="truncate text-[11px] text-muted-foreground">{allDetail ?? `${fmtCompact(allDownloads)} downloads`}</span>
              </span>
            </button>
          </li>
          {included.map(renderApp)}
        </ul>
      </div>
    </nav>
  )
}
