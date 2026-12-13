/**
 * Répétition espacée — calendrier simple et lisible, fidèle à la pratique traditionnelle
 * des cercles de mémorisation : le jour même, le lendemain, puis intervalles croissants.
 * Succès → étape suivante ; échec → retour deux étapes en arrière (jamais sous le lendemain).
 */

/** Intervalles en jours entre révisions, par étape. */
export const INTERVALS = [0, 1, 2, 4, 7, 14, 30, 60, 120] as const

/** Dernière étape à partir de laquelle le segment est considéré comme acquis. */
export const KNOWN_STEP = 6 // 30 jours sans faute : consolidé

const DAY = 24 * 60 * 60 * 1000

export function nextReview(step: number, from = Date.now()): number {
  const days = INTERVALS[Math.min(step, INTERVALS.length - 1)]
  return from + days * DAY
}

/** Résultat d'une auto-évaluation. */
export type Grade = 'known' | 'fragile'

export function gradeStep(current: number, grade: Grade): number {
  if (grade === 'known') return Math.min(current + 1, INTERVALS.length - 1)
  return Math.max(1, current - 2)
}

export function statusFor(step: number): 'learning' | 'review' | 'known' {
  if (step >= KNOWN_STEP) return 'known'
  return step <= 1 ? 'learning' : 'review'
}

/** Début du jour local — les révisions « du jour » se comparent à minuit, pas à l'instant. */
export function startOfToday(now = Date.now()): number {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export function isDueToday(due: number, now = Date.now()): boolean {
  return due < startOfToday(now) + DAY
}

export function overdueDays(due: number, now = Date.now()): number {
  return Math.max(0, Math.floor((startOfToday(now) - due) / DAY) + (isDueToday(due, now) ? 0 : 0))
}
