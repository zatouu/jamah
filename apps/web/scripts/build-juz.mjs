// Genere src/content/quran/juz.json : les 30 ajza calcules depuis les donnees
// de versets (champ juz de chaque verset — division traditionnelle verifiee :
// juz 30 a 78:1, juz 29 a 67:1). Nom = premiers mots du premier verset,
// la methode de nommage traditionnelle elle-meme.
// Usage : node apps/web/scripts/build-juz.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const quranDir = join(root, 'src/content/quran')

const MARKER = '۞'
const stripNoise = (text) =>
  text
    .replaceAll(MARKER, '')
    .replaceAll('ٱ', 'ا')
    .trim()

const juzs = new Map()
for (let surah = 1; surah <= 114; surah++) {
  const data = JSON.parse(readFileSync(join(quranDir, `surah-${surah}.json`), 'utf8'))
  for (const v of data.verses) {
    if (!juzs.has(v.juz)) juzs.set(v.juz, [])
    juzs.get(v.juz).push({ surah, n: v.n, ar: v.ar })
  }
}

const out = []
for (const juz of [...juzs.keys()].sort((a, b) => a - b)) {
  const verses = juzs.get(juz)
  const first = verses[0]
  const last = verses[verses.length - 1]
  // nomme par les deux premiers mots du premier verset — sauf debut de sourate
  // a bismillah integree (juz 1) ou le premier verset est suffisamment parlant
  const words = stripNoise(first.ar).split(/\s+/).slice(0, 2).join(' ')
  const surahs = [...new Set(verses.map((v) => v.surah))]
  out.push({
    juz,
    nameAr: words,
    startSurah: first.surah,
    startVerse: first.n,
    endSurah: last.surah,
    endVerse: last.n,
    verseCount: verses.length,
    surahs,
  })
}

if (out.length !== 30) throw new Error(`30 ajza attendus, ${out.length} trouves`)
const total = out.reduce((acc, j) => acc + j.verseCount, 0)
if (total !== 6236) throw new Error(`6236 versets attendus, ${total} trouves`)

writeFileSync(join(quranDir, 'juz.json'), JSON.stringify(out, null, 2) + '\n')
console.log(`juz.json : ${out.length} ajza, ${total} versets`)
