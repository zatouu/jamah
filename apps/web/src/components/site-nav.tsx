'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { InstallApp } from './install-app'
import type { Locale } from '@/i18n/config'
import { localePath } from '@/lib/paths'
import { BookIcon, HomeIcon, LibraryIcon, MenuIcon, QuranIcon } from './icons'

export type NavItem = { href: string; label: string; children: { href: string; label: string }[] }

type Props = {
  items: NavItem[]
  labels: { mainNav: string; openMenu: string; closeMenu: string; overview: string }
}

function useIsActive() {
  const pathname = usePathname() ?? ''
  return (href: string) => pathname === href || pathname.startsWith(`${href}/`)
}

export function DesktopNav({ items, labels }: Props) {
  const isActive = useIsActive()
  return (
    <nav aria-label={labels.mainNav} className="ms-auto hidden xl:block">
      <ul className="flex items-center gap-0.5">
        {items.map((item, index) => {
          const active = isActive(item.href)
          const align = index >= items.length - 2 ? 'end-0' : 'start-0'
          return (
            <li key={item.href} className="group relative">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`block rounded-lg px-2 py-2 text-[0.82rem] transition-colors hover:bg-forest-50 hover:text-forest-800 2xl:px-3 2xl:text-[0.92rem] ${
                  active ? 'text-forest-800 shadow-[inset_0_-2px_0_var(--color-ochre)]' : 'text-ink/80'
                }`}
              >
                {item.label}
              </Link>
              <div className={`invisible absolute ${align} top-full z-50 pt-2 opacity-0 transition duration-150 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100`}>
                <ul className="w-72 rounded-card border border-line bg-paper p-2 shadow-[0_18px_40px_-18px_rgb(15_61_46/0.35)]">
                  {item.children.map((child) => (
                    <li key={child.href}>
                      <Link
                        href={child.href}
                        aria-current={isActive(child.href) ? 'page' : undefined}
                        className="block rounded-lg px-3 py-2 text-sm text-ink/80 hover:bg-forest-50 hover:text-forest-800 aria-[current=page]:bg-forest-50 aria-[current=page]:text-forest-800"
                      >
                        {child.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

const tabs = [
  { path: '', icon: HomeIcon, fr: 'Accueil', ar: 'الرئيسية', en: 'Home' },
  { path: 'islam/coran', icon: QuranIcon, fr: 'Coran', ar: 'القرآن', en: 'Quran' },
  { path: 'memorisation', icon: BookIcon, fr: 'Apprendre', ar: 'الحفظ', en: 'Learn' },
  { path: 'bibliotheque/ouvrages', icon: LibraryIcon, fr: 'Livres', ar: 'الكتب', en: 'Books' },
]

export function MobileNav({ items, labels, locale }: Props & { locale: Locale }) {
  const pathname = usePathname()
  const isActive = useIsActive()
  const [open, setOpen] = useState(false)
  const [openedFor, setOpenedFor] = useState(pathname)

  // Fermeture automatique après une navigation.
  if (open && openedFor !== pathname) setOpen(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    const desktop = matchMedia('(min-width: 80rem)')
    const close = () => setOpen(false)
    desktop.addEventListener('change', close)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      desktop.removeEventListener('change', close)
      document.body.style.overflow = ''
    }
  }, [open])

  return (
    <nav aria-label={labels.mainNav} className="mobile-tabs fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-paper text-ink/75 shadow-[0_-4px_24px_#102e2410] xl:hidden">
      {tabs.map(({ icon: Icon, path, ...title }) => {
        const href = localePath(locale, path)
        const active = path ? isActive(href) : pathname === href
        return (
          <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={active && !open ? 'page' : undefined}>
            <Icon />
            {title[locale]}
          </Link>
        )
      })}
      <button
        type="button"
        aria-expanded={open}
        aria-controls="mobile-nav"
        aria-label={open ? labels.closeMenu : labels.openMenu}
        onClick={() => {
          setOpenedFor(pathname)
          setOpen((v) => !v)
        }}
      >
        {open ? (
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        ) : (
          <MenuIcon />
        )}
        {{ fr: 'Menu', ar: 'القائمة', en: 'Menu' }[locale]}
      </button>

        <div hidden={!open} className="fixed inset-x-0 bottom-[var(--tabs)] top-16 z-40 bg-ink/30 xl:hidden" onClick={() => setOpen(false)}>
          <nav
            id="mobile-nav"
            aria-label={labels.mainNav}
            onClick={(e) => {
              if (!(e.target as Element).closest('a')) e.stopPropagation()
            }}
            className="ms-auto h-full w-full max-w-sm overflow-y-auto border-s border-line bg-paper p-3 shadow-xl"
          >
            <InstallApp locale={locale} open={open} />
            {open && <ul className="space-y-1">
              {items.map((item) => (
                <li key={item.href}>
                  <details open={isActive(item.href)} className="group rounded-lg">
                    <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg px-3 py-3 text-[0.95rem] text-ink hover:bg-forest-50 [&::-webkit-details-marker]:hidden">
                      <span className={isActive(item.href) ? 'font-medium text-forest-800' : ''}>{item.label}</span>
                      <svg viewBox="0 0 24 24" className="size-4 text-muted transition group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden>
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </summary>
                    <ul className="mb-2 ms-3 border-s border-line ps-2">
                      <li>
                        <Link href={item.href} className="block rounded-lg px-3 py-2 text-sm font-medium text-forest-700 hover:bg-forest-50">
                          {labels.overview}
                        </Link>
                      </li>
                      {item.children.map((child) => (
                        <li key={child.href}>
                          <Link
                            href={child.href}
                            aria-current={isActive(child.href) ? 'page' : undefined}
                            className="block rounded-lg px-3 py-2 text-sm text-ink/80 hover:bg-forest-50 aria-[current=page]:bg-forest-50 aria-[current=page]:text-forest-800"
                          >
                            {child.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </details>
                </li>
              ))}
            </ul>}
          </nav>
        </div>
    </nav>
  )
}
