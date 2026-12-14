/**
 * Vocabulaire coranique — extraction des mots fréquents depuis les JSON de sourates.
 * Produit src/content/quran/vocabulary.json : pour chacune des N formes les plus
 * fréquentes — forme bare (clé), forme vocalisée la plus courante, rang, occurrences
 * totales et première occurrence (ancre par défaut de la carte).
 *
 * La forme bare regroupe les flexions casuelles : voyelles et signes retirés,
 * alif wasla normalisé — allahou et allahi sont le même mot. Les signes de pause
 * autonomes (waqf) ne sont pas des mots et ne comptent pas.
 *
 * Usage : node apps/web/scripts/build-vocabulary.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const quranDir = join(here, '..', 'src', 'content', 'quran')

const LIMIT = 300

// voyelles, tanwin et signes divers (U+064B-U+065F), alif suscrit (U+0670), tatweel (U+0640), signes coraniques attaches (U+06D6-U+06ED)
const DIACRITICS = /[ً-ٰٟـۖ-ۭ]/g
// signes de pause coraniques autonomes (U+06D6-U+06ED) et marques diverses
const WAQF = /^[ـۖ-ۭ]+$/
// lettres arabes (U+0621-U+063A hamza-ghayn, U+0641-U+064A fa-ya)
const ARABIC_LETTER = /[ء-غف-ي]/
// alif wasla (U+0671)
const ALEF_WASLA = /ٱ/g

/** Forme bare : lettres seules — regroupe les désinences casuelles d'un même lexème. */
function bareForm(word) {
  return word.replace(DIACRITICS, '').replace(ALEF_WASLA, 'ا')
}

/** Vrai pour un vrai mot arabe (au moins une lettre), faux pour les signes de pause. */
function isWord(token) {
  if (WAQF.test(token)) return false
  return ARABIC_LETTER.test(token)
}

const forms = new Map() // bare -> { count, variants: Map<vocalized, count>, first: {s,v,pos} }
let totalTokens = 0

for (let s = 1; s <= 114; s++) {
  const data = JSON.parse(readFileSync(join(quranDir, `surah-${s}.json`), 'utf8'))
  for (const verse of data.verses) {
    let pos = 0
    for (const token of verse.ar.split(/\s+/).filter(Boolean)) {
      if (!isWord(token)) continue
      pos += 1
      totalTokens += 1
      const bare = bareForm(token)
      let entry = forms.get(bare)
      if (!entry) {
        entry = { count: 0, variants: new Map(), first: { s, v: verse.n, pos } }
        forms.set(bare, entry)
      }
      entry.count += 1
      entry.variants.set(token, (entry.variants.get(token) ?? 0) + 1)
    }
  }
}

const ranked = [...forms.entries()].sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0], 'ar'))

// signes coraniques d'annotation (petites lettres de recitation) — retires de la forme
// de citation pour l'affichage, la cle bare les ignore deja de toute facon
const ANNOTATION = /[ۖ-ۭ]/g

function citationForm(variants) {
  return [...variants.entries()].sort((a, b) => b[1] - a[1])[0][0].replace(ANNOTATION, '')
}

const top = ranked.slice(0, LIMIT).map(([bare, entry], i) => ({
  bare,
  citation: citationForm(entry.variants),
  rank: i + 1,
  count: entry.count,
  first: entry.first,
}))

const covered = top.reduce((acc, w) => acc + w.count, 0)
const out = {
  generated: new Date().toISOString().slice(0, 10),
  totalTokens,
  distinctForms: forms.size,
  coverage: Math.round((covered / totalTokens) * 1000) / 10,
  words: top,
}
writeFileSync(join(quranDir, 'vocabulary.json'), JSON.stringify(out, null, 2) + '\n')
console.log(`top ${LIMIT} ecrit — couverture ${out.coverage}% sur ${totalTokens} occurrences`)
console.log('formes distinctes total:', forms.size)
