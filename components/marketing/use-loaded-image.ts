'use client'

import { useEffect, useState } from 'react'

/**
 * The newest image of `src` that has finished loading (`initial` until then), so a preview keeps
 * its last picture while the next one draws. Loads through `new Image()`, whose handlers are set
 * before the download starts: an <img> in server-rendered HTML can finish (from cache, or just
 * fast) before React hydrates and listens, and its spinner would then never clear.
 */
export function useLoadedImage(src: string, initial: string | null = null) {
  const [shown, setShown] = useState(initial)
  const [failed, setFailed] = useState<string | null>(null)
  useEffect(() => {
    if (shown === src) return
    let live = true
    const img = new Image()
    img.onload = () => live && setShown(src)
    img.onerror = () => live && setFailed(src)
    img.src = src
    return () => {
      live = false
      img.onload = img.onerror = null
    }
  }, [src, shown])
  return { shown, loading: shown !== src && failed !== src, failed: failed === src }
}
