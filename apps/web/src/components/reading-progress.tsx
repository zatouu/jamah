'use client'

import { useEffect, useState } from 'react'

// Barre de progression de lecture — fine, en haut de l'écran, sous l'en-tête.
// Purement visuelle : n'interfère ni avec le défilement ni avec les ancres.
export function ReadingProgress() {
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    let frame = 0
    const update = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight
      setProgress(scrollable > 0 ? Math.min(1, window.scrollY / scrollable) : 0)
    }
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] bg-transparent">
      <div
        className="h-full bg-ochre transition-[width] duration-100 ease-out rtl:mr-auto rtl:ml-0"
        style={{ width: `${progress * 100}%` }}
      />
    </div>
  )
}
