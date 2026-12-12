'use client'

import { useEffect } from 'react'

// Enregistrement du service worker — côté client uniquement, silencieux en cas d'échec.
export function PwaRegister() {
  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {})
    }
  }, [])
  return null
}
