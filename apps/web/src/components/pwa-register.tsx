'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

// Enregistrement du service worker — côté client uniquement, silencieux en cas d'échec.
export function PwaRegister() {
  const path = usePathname()
  useEffect(() => {
    if (!('serviceWorker' in navigator) || process.env.NODE_ENV !== 'production') return
    navigator.serviceWorker.register('/sw.js').catch(() => {})

    // Les liens Next ne chargent pas le document HTML. Hors ligne, laisser le
    // navigateur naviguer directement vers le document conservé par le worker.
    const navigate = (event: MouseEvent) => {
      if (navigator.onLine || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      const link = event.target instanceof Element && event.target.closest('a')
      if (!link || link.target || link.download || link.origin !== location.origin || link.pathname === location.pathname) return
      event.stopPropagation()
    }
    document.addEventListener('click', navigate, true)
    return () => document.removeEventListener('click', navigate, true)
  }, [])

  useEffect(() => {
    if (!('serviceWorker' in navigator) || process.env.NODE_ENV !== 'production') return
    const assets = performance.getEntriesByType('resource').map((entry) => entry.name)
      .filter((url) => url.startsWith(`${location.origin}/_next/static/`))
    const htmlPath = location.search ? null : path
    navigator.serviceWorker.ready.then(({ active }) => {
      active?.postMessage({ type: 'visited', path: htmlPath, locale: path.split('/')[1], assets })
    })
  }, [path])
  return null
}
