'use client'

import { useEffect, useRef, useState } from 'react'
import type { Locale } from '@/i18n/config'

type InstallPrompt = Event & { prompt: () => Promise<unknown> }

const copy = {
  fr: ['Installer Jamah', 'Dans Safari, touchez Partager, puis « Sur l’écran d’accueil » et « Ajouter ».', 'Dans le menu du navigateur, choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil » si disponible.'],
  ar: ['تثبيت جماعة', 'في سفاري، اضغط على مشاركة ثم «إضافة إلى الشاشة الرئيسية» ثم «إضافة».', 'من قائمة المتصفح اختر تثبيت التطبيق أو الإضافة إلى الشاشة الرئيسية إن كان الخيار متاحاً.'],
  en: ['Install Jamah', 'In Safari, tap Share, then Add to Home Screen and Add.', 'In your browser menu, choose Install app or Add to Home Screen if available.'],
}

// Keep listening while the menu is closed: the browser offers the prompt only once.
export function InstallApp({ locale, open }: { locale: Locale; open: boolean }) {
  const prompt = useRef<InstallPrompt | null>(null)
  const [installed, setInstalled] = useState(false)
  const [help, setHelp] = useState('')
  const [label, ios, browser] = copy[locale]

  useEffect(() => {
    const standalone = matchMedia('(display-mode: standalone)')
    const done = () => setInstalled(true)
    const ready = (event: Event) => {
      event.preventDefault()
      prompt.current = event as InstallPrompt
      setHelp('')
    }
    window.addEventListener('beforeinstallprompt', ready)
    window.addEventListener('appinstalled', done)
    if (standalone.matches || ('standalone' in navigator && navigator.standalone)) done()
    return () => {
      window.removeEventListener('beforeinstallprompt', ready)
      window.removeEventListener('appinstalled', done)
    }
  }, [])

  if (!open || installed) return null
  function install() {
    const event = prompt.current
    prompt.current = null
    if (event) {
      event.prompt().catch(() => setHelp(browser))
      return
    }
    const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    setHelp(apple ? ios : browser)
  }
  return (
    <div className="mb-3 rounded-card bg-forest-50 p-2 text-sm text-forest-900">
      <button onClick={install} type="button" className="flex min-h-11 w-full items-center gap-3 px-3 font-semibold">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
          <path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5" />
        </svg>
        {label}
      </button>
      {help && <p role="status" className="px-3 pb-2 leading-relaxed">{help}</p>}
    </div>
  )
}
