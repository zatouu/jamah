#!/usr/bin/env node
// Importe le flux RSS de la chaîne YouTube officielle dans Directus — chaque vidéo
// nouvelle arrive en BROUILLON : la Jamah choisit ce qui est publié (type, thèmes,
// langue, intervenants restent à renseigner à la validation). Idempotent : la clé
// de déduplication est l'identifiant YouTube, unique dans le modèle.
// Le flux RSS ne donne que les 15 dernières vidéos — l'historique complet demandera
// la clé YouTube Data API (feuille de route, phase 2).
//
// Usage : DIRECTUS_URL=… DIRECTUS_TOKEN=… node cms/scripts/import-youtube.mjs
//         (ou DIRECTUS_ADMIN_EMAIL / DIRECTUS_ADMIN_PASSWORD, comme bootstrap.mjs)
// Variables optionnelles : YOUTUBE_CHANNEL_ID (défaut : chaîne SAYROUL ABAD),
// IMPORT_STATUS (défaut draft), IMPORT_DRY_RUN=1 pour simuler.
import { connect, fail } from './lib.mjs'

const CHANNEL_ID = process.env.YOUTUBE_CHANNEL_ID ?? 'UCaUPqk9qgC9tkh16mZF6OCQ'
const STATUS = process.env.IMPORT_STATUS ?? 'draft'
const DRY = process.env.IMPORT_DRY_RUN === '1'

const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`)
if (!res.ok) fail(`flux RSS YouTube injoignable (HTTP ${res.status})`)
const xml = await res.text()

const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, body]) => {
  const pick = (tag) => {
    const m = body.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))
    if (!m) return null
    const text = m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim()
    return text.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  }
  return {
    youtube_id: pick('yt:videoId'),
    title: pick('title'),
    description: pick('media:description') ?? '',
    published_at: pick('published'),
  }
}).filter((e) => e.youtube_id && e.title)

if (!entries.length) fail('aucune entrée dans le flux — la chaîne a-t-elle des vidéos publiques ?')
console.log(`${entries.length} vidéos dans le flux RSS`)

const api = await connect()
const existing = await api('GET', `/items/videos?fields=id,youtube_id&limit=-1`)
const known = new Map((existing ?? []).map((v) => [v.youtube_id, v.id]))

let created = 0
for (const entry of entries) {
  if (known.has(entry.youtube_id)) {
    // corrige les titres importes avant le decodage des entites XML
    await api('PATCH', `/items/videos/${known.get(entry.youtube_id)}`, { title: entry.title, description: entry.description.slice(0, 5000) }).catch(() => {})
    continue
  }
  const payload = {
    status: STATUS,
    youtube_id: entry.youtube_id,
    title: entry.title,
    description: entry.description.slice(0, 5000),
    published_at: entry.published_at,
    availability: 'public',
  }
  if (DRY) {
    console.log(`[simulation] créerait : ${entry.youtube_id} — ${entry.title}`)
    created++
    continue
  }
  await api('POST', '/items/videos', payload)
  console.log(`créée : ${entry.youtube_id} — ${entry.title}`)
  created++
}
console.log(created ? `${created} vidéo(s) importée(s) en « ${STATUS} » — à valider dans Directus.` : 'rien de nouveau — tout est déjà importé.')
