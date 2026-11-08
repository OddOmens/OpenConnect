"use client"

import * as React from "react"
import Link from "next/link"
import { ChevronDown, ChevronUp, EyeOff, GripVertical, Plus, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { ConfirmButton } from "@/components/ui/confirm-button"
import { Segmented } from "./section"
import { SECTIONS, SectionId, SectionWidth, UiPrefs } from "@/lib/prefs"
import { cn } from "@/lib/utils"

/** The bar across the top while customizing: add sections back, metrics per row, reset, done. */
export function CustomizeBar({ prefs, onPrefs, onReset, onDone }: { prefs: UiPrefs; onPrefs: (p: Partial<UiPrefs>) => void; onReset: () => void; onDone: () => void }) {
  const hidden = prefs.sectionOrder.filter((s) => prefs.hiddenSections.includes(s))
  return (
    <div className="sticky top-12 z-20 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-tint/40 bg-card/90 px-4 py-3 shadow-sm backdrop-blur-xl md:top-2">
      <div className="min-w-0 flex-1 basis-64">
        <div className="text-sm font-medium">Customizing the dashboard</div>
        <div className="text-xs text-muted-foreground">
          <span className="[@media(hover:none)]:hidden">Drag a section by its handle, or a metric by its card, to move it. </span>
          <span className="[@media(hover:hover)]:hidden">Use the arrows to move a section. </span>
          Changes save as you go.
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" disabled={!hidden.length}>
              <Plus className="mr-1.5 h-4 w-4" /> Add a section
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">Hidden sections</DropdownMenuLabel>
            {hidden.map((s) => (
              <DropdownMenuItem key={s} onSelect={() => onPrefs({ hiddenSections: prefs.hiddenSections.filter((x) => x !== s) })}>
                {SECTIONS[s]}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          Metrics per row
          <Segmented
            value={String(prefs.kpiColumns) as "3" | "4" | "5" | "6"}
            onChange={(v) => onPrefs({ kpiColumns: Number(v) as UiPrefs["kpiColumns"] })}
            options={(["3", "4", "5", "6"] as const).map((n) => ({ value: n, label: n }))}
          />
        </label>
        <ConfirmButton variant="ghost" size="sm" question="Put the dashboard layout back to the defaults?" confirmLabel="Reset layout" onConfirm={onReset}>
          <RotateCcw className="mr-1.5 h-4 w-4" /> Reset
        </ConfirmButton>
        <Button asChild variant="ghost" size="sm">
          <Link href="/settings#customize">More options</Link>
        </Button>
        <Button size="sm" onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  )
}

interface FrameProps {
  id: SectionId
  index: number
  count: number
  width: SectionWidth
  onWidth: (w: SectionWidth) => void
  onMove: (delta: number) => void
  onHide: () => void
  handle: React.HTMLAttributes<HTMLElement> & { draggable: boolean }
  children: React.ReactNode
}

/** A section while customizing: a strip on top to drag, size, move or hide it. */
export function WidgetFrame({ id, index, count, width, onWidth, onMove, onHide, handle, children }: FrameProps) {
  const arrow = "rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30"
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 rounded-lg border border-dashed border-border bg-card px-2 py-1.5">
        <span {...handle} title="Drag to move" className="cursor-grab rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground active:cursor-grabbing [@media(hover:none)]:hidden">
          <GripVertical className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{SECTIONS[id]}</span>
        {id !== "kpis" && (
          <Segmented
            value={width}
            onChange={onWidth}
            options={[
              { value: "full", label: "Full" },
              { value: "half", label: "Half" },
            ]}
            className="hidden xl:inline-flex"
          />
        )}
        <button onClick={() => onMove(-1)} disabled={index === 0} className={arrow} aria-label={`Move ${SECTIONS[id]} up`} title="Move up">
          <ChevronUp className="h-4 w-4" />
        </button>
        <button onClick={() => onMove(1)} disabled={index === count - 1} className={arrow} aria-label={`Move ${SECTIONS[id]} down`} title="Move down">
          <ChevronDown className="h-4 w-4" />
        </button>
        <button onClick={onHide} className={cn(arrow, "hover:text-destructive")} aria-label={`Hide ${SECTIONS[id]}`} title="Hide this section">
          <EyeOff className="h-4 w-4" />
        </button>
      </div>
      {children}
    </div>
  )
}
