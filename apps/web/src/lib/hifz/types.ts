/**
 * Mémorisation (hifz) — modèle de données.
 * Tout est local à l'appareil (IndexedDB) : aucune donnée personnelle ne quitte le téléphone.
 * Le moteur ne connaît que des « segments chaînés » — un verset de Coran aujourd'hui,
 * un vers de poème demain : même machine.
 */

export type ContentKind = 'quran' | 'poem'

/** Un plan de mémorisation : une sourate (ou plus tard un poème) prise à son rythme. */
export type Plan = {
  id: string
  kind: ContentKind
  /** numéro de sourate pour kind=quran */
  ref: number
  /** versets nouveaux par session (rythme choisi) */
  pace: number
  /** prochain verset à apprendre (1-based) */
  position: number
  /** nombre total de segments */
  total: number
  createdAt: number
  /** dernière activité (tri du tableau de bord) */
  touchedAt: number
}

export type SegmentStatus = 'learning' | 'review' | 'known'

/** Progression d'un segment (verset). Clé : `quran:<sourate>:<verset>`. */
export type Entry = {
  key: string
  kind: ContentKind
  ref: number
  n: number
  status: SegmentStatus
  /** étape de répétition espacée (index dans INTERVALS) */
  step: number
  /** date de prochaine révision, ms epoch */
  due: number
  updatedAt: number
}

/**
 * Rotation d'un mot de vocabulaire. Clé : forme bare du mot.
 * Même calendrier de répétition espacée que les versets.
 */
export type VocabEntry = {
  key: string
  /** étape de répétition espacée (index dans INTERVALS) */
  step: number
  /** date de prochaine révision, ms epoch */
  due: number
  introducedAt: number
  updatedAt: number
}

/** Un verset tel que le moteur de session le consomme (indépendant de la source). */
export type Segment = {
  n: number
  ar: string
  tr: string
  /** translittération mot à mot alignée sur les mots arabes (source Quran.com) — masquage exact */
  trw?: string[]
  /** numéro global du verset (1–6236) pour l'audio — absent pour les futurs poèmes */
  audio?: number
  translation: string
}
