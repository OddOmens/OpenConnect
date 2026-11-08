"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

/** `items` with `item` moved to where `target` is. */
export function moveTo<T>(items: T[], item: T, target: T): T[] {
  const from = items.indexOf(item)
  const to = items.indexOf(target)
  if (from < 0 || to < 0 || from === to) return items
  const next = items.filter((x) => x !== item)
  next.splice(to, 0, item)
  return next
}

/**
 * Reordering a list by drag and drop (mouse and trackpad; touch screens use the arrows).
 * `props(id)` makes an element both draggable and a drop target; with `handle(id)` and
 * `target(id)` the drag starts from a handle only, so a chart inside can still be used.
 */
export function useDragList<T extends string>(items: T[], onChange: (next: T[]) => void) {
  const [dragging, setDragging] = React.useState<T | null>(null)
  const [over, setOver] = React.useState<T | null>(null)
  const end = () => {
    setDragging(null)
    setOver(null)
  }

  const handle = (id: T): React.HTMLAttributes<HTMLElement> & { draggable: boolean } => ({
    draggable: true,
    onDragStart: (e) => {
      setDragging(id)
      e.dataTransfer.effectAllowed = "move"
      e.dataTransfer.setData("text/plain", id)
    },
    onDragEnd: end,
  })

  const target = (id: T): React.HTMLAttributes<HTMLDivElement> => ({
    onDragOver: (e) => {
      if (!dragging) return
      e.preventDefault()
      e.dataTransfer.dropEffect = "move"
      if (over !== id) setOver(id)
    },
    onDrop: (e) => {
      e.preventDefault()
      if (dragging && dragging !== id) onChange(moveTo(items, dragging, id))
      end()
    },
    className: cn(dragging === id && "opacity-40", over === id && dragging && dragging !== id && "ring-2 ring-tint ring-offset-2 ring-offset-canvas"),
  })

  const props = (id: T): React.HTMLAttributes<HTMLDivElement> & { draggable: boolean } => ({ ...target(id), ...handle(id) })

  return { props, handle, target, dragging }
}
