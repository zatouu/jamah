import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

type Page = { passages?: { ar: string; fr: string; tr?: string }[]; passagesMethod?: string; translitMethod?: string }

const dir = join(process.cwd(), 'src/content/jawahir')
const page = (n: number): Page => JSON.parse(readFileSync(join(dir, `p${String(n).padStart(3, '0')}.json`), 'utf8'))

describe('passages intercalés de Jawahir', () => {
  // Fusion en cours (19/12) : pages OCR Surya (pairage mise en page, monolingues possibles,
  // passages parfois longs — alignement fin phrase par phrase = chantier post-OCR) +
  // repli provisoire Tesseract (repli-tesseract) / ancienne alignée (minilm-dtw-v1).
  it('couvre le corps parallèle de l’ouvrage avec des passages non vides', () => {
    const methods = ['minilm-dtw-v1', 'ocr-surya-bilingue-pairage-mise-en-page-v1', 'repli-tesseract-en-attente-surya', 'edition-vocalisee-skiredj-alignement-v1']
    const translits = ['ichkil-v0.3+simple-latin-v1', 'simple-latin-v1']
    let total = 0
    for (let n = 5; n <= 155; n++) {
      const data = page(n)
      expect(methods, `page ${n}`).toContain(data.passagesMethod)
      expect(translits, `page ${n}`).toContain(data.translitMethod)
      expect(data.passages?.length, `page ${n}`).toBeGreaterThan(0)
      for (const passage of data.passages ?? []) {
        expect(passage.ar.trim().length + passage.fr.trim().length, `page ${n}`).toBeGreaterThan(0)
        if (passage.ar) expect(passage.tr?.trim().length, `page ${n}`).toBeGreaterThan(0)
        expect(passage.tr ?? '').not.toMatch(/[ء-غف-يٱٰ]/)
        expect(passage.ar.length, `page ${n}`).toBeLessThanOrEqual(4500)
        expect(passage.fr.length, `page ${n}`).toBeLessThanOrEqual(4500)
      }
      total += data.passages?.length ?? 0
    }
    expect(total).toBeGreaterThan(450)  // pairage grossier = passages longs ; remonter a 500+ apres l'alignement fin (chantier post-OCR)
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
