/**
 * Translittération mot à mot — source : API Quran.com v4 (champ words[].transliteration).
 * Aligne chaque mot translittéré sur le mot arabe du même index (même édition outhmani Hafs).
 * Ajoute `trw: string[]` à chaque verset de src/content/quran/surah-N.json.
 *
 * Comptage : les signes de pause autonomes (waqf U+06D6–U+06ED, tatweel…) ne sont pas des
 * mots — ils restent affichés mais ne participent ni à l'alignement ni au masquage.
 * Les rares versets dont la segmentation diffère de Quran.com (une douzaine sur 6236)
 * restent sans trw : l'affichage du masquage utilise alors le repli proportionnel.
 *
 * Les réponses de l'API sont mises en cache hors dépôt pour itérer sans re-télécharger.
 * Usage : node apps/web/scripts/fetch-word-transliteration.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const quranDir = join(here, '..', 'src', 'content', 'quran')
const cacheDir = join(process.env.TEMP || '/tmp', 'qc-cache')
mkdirSync(cacheDir, { recursive: true })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const WAQF = /^[\u0640\u06D6-\u06ED]+$/

async function chapterWords(chapter) {
  const cachePath = join(cacheDir, `ch${chapter}.json`)
  if (existsSync(cachePath)) return JSON.parse(readFileSync(cachePath, 'utf8'))
  const res = await fetch(`https://api.quran.com/api/v4/verses/by_chapter/${chapter}?words=true&word_fields=transliteration&per_page=300`)
  if (!res.ok) throw new Error(`HTTP ${res.status} pour la sourate ${chapter}`)
  const data = await res.json()
  writeFileSync(cachePath, JSON.stringify(data))
  await sleep(250)
  return data
}

let aligned = 0
const fallbacks = []

for (let chapter = 1; chapter <= 114; chapter++) {
  const path = join(quranDir, `surah-${chapter}.json`)
  const local = JSON.parse(readFileSync(path, 'utf8'))
  const data = await chapterWords(chapter)
  const byKey = new Map(data.verses.map((v) => [v.verse_key, v]))

  for (const verse of local.verses) {
    const api = byKey.get(`${chapter}:${verse.n}`)
    const words = api ? api.words.filter((w) => w.char_type_name === 'word') : []
    const wordTokenCount = verse.ar.split(/\s+/).filter(Boolean).filter((t) => !WAQF.test(t)).length
    if (words.length === wordTokenCount && words.every((w) => w.transliteration?.text)) {
      verse.trw = words.map((w) => w.transliteration.text)
      aligned++
    } else {
      delete verse.trw
      fallbacks.push(`${chapter}:${verse.n}`)
    }
  }

  writeFileSync(path, JSON.stringify(local))
}

console.log(`alignés : ${aligned}/6236 versets`)
console.log(`repli proportionnel : ${fallbacks.length} — ${fallbacks.join(' ')}`)
