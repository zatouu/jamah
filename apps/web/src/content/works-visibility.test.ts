import { describe, expect, it } from 'vitest'
import { getWork, isWorkVisible, works } from '@/content/works'

describe('visibilité des ouvrages', () => {
  it('tous les ouvrages du registre sont visibles par défaut (published omis)', () => {
    for (const w of Object.values(works)) {
      expect(w.published === undefined || typeof w.published === 'boolean', w.slug).toBe(true)
      expect(isWorkVisible(w), w.slug).toBe(true)
      expect(getWork(w.slug), w.slug).not.toBeNull()
    }
  })

  it('un ouvrage masqué est exclu de la lecture et du catalogue', () => {
    const masque = { ...works['dua-khatm-al-quran'], published: false }
    expect(isWorkVisible(masque)).toBe(false)
  })

  it('un slug inconnu ne retourne rien', () => {
    expect(getWork('slug-inexistant')).toBeNull()
  })
})
