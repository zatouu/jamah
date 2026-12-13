import { describe, expect, it } from 'vitest'
import { KNOWN_STEP, gradeStep, isDueToday, nextReview, startOfToday, statusFor } from './srs'

describe('répétition espacée', () => {
  it('succès fait avancer, échec fait reculer de deux sans passer sous le lendemain', () => {
    expect(gradeStep(0, 'known')).toBe(1)
    expect(gradeStep(3, 'fragile')).toBe(1)
    expect(gradeStep(5, 'fragile')).toBe(3)
    expect(gradeStep(1, 'fragile')).toBe(1)
  })
  it('borne haute : reste dans les intervalles', () => {
    expect(gradeStep(8, 'known')).toBe(8)
  })
  it('statut dérivé de l’étape', () => {
    expect(statusFor(0)).toBe('learning')
    expect(statusFor(3)).toBe('review')
    expect(statusFor(KNOWN_STEP)).toBe('known')
  })
  it('première révision le jour même, puis intervalles croissants', () => {
    const t0 = startOfToday()
    expect(nextReview(0, t0)).toBe(t0)
    expect(nextReview(1, t0)).toBe(t0 + 86400000)
    expect(nextReview(2, t0)).toBe(t0 + 2 * 86400000)
  })
  it('une révision est due dans la journée même si son heure est plus tard', () => {
    const morning = startOfToday() + 8 * 3600000
    expect(isDueToday(startOfToday() + 20 * 3600000, morning)).toBe(true)
    expect(isDueToday(startOfToday() + 30 * 3600000, morning)).toBe(false)
  })
})
