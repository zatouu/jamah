import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

type Page = { passages?: { ar: string; fr: string; tr?: string }[]; passagesMethod?: string; translitMethod?: string }

const dir = join(process.cwd(), 'src/content/jawahir')
const page = (n: number): Page => JSON.parse(readFileSync(join(dir, `p${String(n).padStart(3, '0')}.json`), 'utf8'))

describe('passages intercalés de Jawahir', () => {
  it('couvre le corps parallèle de l’ouvrage avec des passages non vides', () => {
    let total = 0
    for (let n = 5; n <= 155; n++) {
      const data = page(n)
      expect(data.passagesMethod, `page ${n}`).toBe('minilm-dtw-v1')
      expect(data.translitMethod, `page ${n}`).toBe('ichkil-v0.3+simple-latin-v1')
      expect(data.passages?.length, `page ${n}`).toBeGreaterThan(0)
      for (const passage of data.passages ?? []) {
        expect(passage.ar.trim().length).toBeGreaterThan(0)
        expect(passage.fr.trim().length).toBeGreaterThan(0)
        expect(passage.tr?.trim().length, `page ${n}`).toBeGreaterThan(0)
        expect(passage.tr).not.toMatch(/[ء-غف-يٱٰ]/)
        expect(passage.ar.length).toBeLessThanOrEqual(500)
        expect(passage.fr.length).toBeLessThanOrEqual(1000)
      }
      total += data.passages?.length ?? 0
    }
    expect(total).toBeGreaterThan(750)
  })



  it('conserve tout le texte source dans les passages, sans perte ni duplication', () => {
    const compact = (text: string) => text.replace(/\s+/g, '')
    let frenchPassages = ''
    const frenchPages: string[] = []
    for (let n = 5; n <= 155; n++) {
      const data = page(n) as Page & { ar: string; fr: string }
      expect(compact((data.passages ?? []).map((passage) => passage.ar).join(''))).toBe(compact(data.ar))
      frenchPassages += (data.passages ?? []).map((passage) => passage.fr).join('')
      frenchPages.push(data.fr)
    }
    expect(compact(frenchPassages)).toBe(compact(frenchPages.join(' ')))
  })

  it('ne duplique pas les pages de présentation non parallèles', () => {
    expect(readdirSync(dir).filter((name) => /^p00[1-4]\.json$/.test(name))).toHaveLength(4)
    for (const n of [1, 2, 3, 4]) expect(page(n).passages).toBeUndefined()
  })
})
