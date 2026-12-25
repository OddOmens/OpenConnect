'use client'

import dynamic from 'next/dynamic'
import { STUDIO_HOST } from './studio-nav'

// The editor works with the browser from its first render (URL, storage, pointer, live
// updates), so it only renders there. Its API stays in the studio container, at /studio/api.
const Editor = dynamic(() => import('@studio/Editor').then((m) => m.Editor), { ssr: false })

/** The studio's editor, with OpenConnect's side bar in its side panel. */
export function StudioEditor() {
  return <Editor host={STUDIO_HOST} />
}
