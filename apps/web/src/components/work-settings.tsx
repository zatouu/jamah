'use client'

import { useRef, useState, useSyncExternalStore } from 'react'

const copy = {
  fr: ['Réglages de lecture', 'Papier', 'Sépia', 'Nuit', 'Bilingue', 'Arabe', 'Français', 'Lecture immersive', 'Interligne', 'Fermer', 'Affichage', 'Calligraphie', 'Translittération'],
  ar: ['إعدادات القراءة', 'ورق', 'بني فاتح', 'ليلي', 'اللغتان', 'العربية', 'الفرنسية', 'قراءة بلا تشتيت', 'تباعد الأسطر', 'إغلاق', 'العرض', 'الخط', 'النطق بالحروف اللاتينية'],
  en: ['Reading settings', 'Paper', 'Sepia', 'Night', 'Bilingual', 'Arabic', 'French', 'Focus mode', 'Line spacing', 'Close', 'Display', 'Arabic font', 'Transliteration'],
}
const key = 'jamah-work-settings'
const defaults = { theme: 'paper', language: 'both', font: 'naskh', arabic: 24, french: 18, spacing: 2, focus: false, latin: true }

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}')
    return { ...defaults, ...saved } as typeof defaults
  } catch {
    return defaults
  }
}

export function useWorkSettings(lang: string, hasArabic: boolean) {
  const modal = useRef<HTMLDialogElement>(null)
  const [saved, setSaved] = useState(load)
  const hydrated = useSyncExternalStore(() => () => {}, () => true, () => false)
  const prefs = hydrated ? saved : defaults
  const l = copy[lang as keyof typeof copy] ?? copy.fr
  function change(patch: Partial<typeof defaults>) {
    const next = { ...prefs, ...patch }
    setSaved(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* Session only. */ }
  }
  const ranges = [
    ['arabic', l[5], 20, 42, 2],
    ['french', l[6], 16, 30, 1],
    ['spacing', l[8], 1.6, 2.6, 0.1],
  ] as const

  return {
    prefs,
    controls: (
      <>
        <button type="button" aria-label={l[0]} aria-haspopup="dialog" onClick={() => modal.current?.showModal()}
          className="size-11 shrink-0 rounded-full border border-line font-serif text-base font-bold">Aa</button>
        <dialog ref={modal} aria-label={l[0]} onClick={(event) => { if (event.target === event.currentTarget) modal.current?.close() }}
          className="fixed inset-0 m-auto max-h-[90dvh] w-[min(92vw,24rem)] rounded-panel bg-paper text-sm text-ink shadow-xl backdrop:bg-ink/50">
          <div className="space-y-4 p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-semibold">{l[0]}</h2>
              <button type="button" className="size-11 rounded-full border border-line text-lg" aria-label={l[9]} onClick={() => modal.current?.close()}>×</button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {['paper', 'sepia', 'night'].map((theme, index) => (
                <button key={theme} type="button" aria-pressed={prefs.theme === theme} onClick={() => change({ theme })}
                  className={`min-h-11 rounded-xl border border-line aria-pressed:ring-2 aria-pressed:ring-ochre ${['bg-ivory', 'bg-[#f3e5c8]', 'bg-[#162422] text-ivory'][index]}`}>
                  {l[index + 1]}
                </button>
              ))}
            </div>
            <label className="flex items-center justify-between">{l[10]}
              <select className="h-11 rounded-lg border border-line px-3" disabled={!hasArabic} value={hasArabic ? prefs.language : 'fr'} onChange={(e) => change({ language: e.target.value })}>
                <option value="both">{l[4]}</option><option value="ar">{l[5]}</option><option value="fr">{l[6]}</option>
              </select>
            </label>
            <label className="flex items-center justify-between">{l[11]}
              <select className="h-11 rounded-lg border border-line px-3" value={prefs.font} onChange={(e) => change({ font: e.target.value })}>
                <option value="naskh">Naskh · نسخ</option><option value="amiri">Amiri · أميري</option><option value="maghribi">Maghribi · مغربي</option>
              </select>
            </label>
            {ranges.map(([field, label, min, max, step]) => (
              <label key={field} className="block">
                {label} · {prefs[field]}{field === 'spacing' ? '' : ' px'}
                <input type="range" className="block h-8 w-full accent-forest-800" min={min} max={max} step={step}
                  value={prefs[field]} onChange={(event) => change({ [field]: event.target.valueAsNumber })} />
              </label>
            ))}
            <label className="flex min-h-11 items-center gap-3 rounded-xl bg-forest-50 px-3 font-medium">
              <input className="size-5 accent-forest-800" type="checkbox" checked={prefs.latin} onChange={(e) => change({ latin: e.target.checked })} />
              {l[12]}
            </label>
            <label className="flex min-h-11 items-center gap-3 rounded-xl bg-forest-50 px-3 font-medium">
              <input className="size-5 accent-forest-800" type="checkbox" checked={prefs.focus} onChange={(e) => change({ focus: e.target.checked })} />
              {l[7]}
            </label>
          </div>
        </dialog>
      </>
    ),
  }
}
