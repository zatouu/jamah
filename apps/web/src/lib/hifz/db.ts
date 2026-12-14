/**
 * Stockage local de la mémorisation — IndexedDB, sans dépendance.
 * Magasins : plans (un par sourate/poème entrepris), entries (un par verset)
 * et vocab (un par mot du vocabulaire en rotation, version 2).
 * Toutes les fonctions sont no-op en dehors du navigateur (rendu serveur).
 */

import type { Entry, Plan, VocabEntry } from './types'

const DB_NAME = 'jamah-hifz'
const DB_VERSION = 2

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains('plans')) db.createObjectStore('plans', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('entries')) db.createObjectStore('entries', { keyPath: 'key' })
      if (!db.objectStoreNames.contains('vocab')) db.createObjectStore('vocab', { keyPath: 'key' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function tx<T>(store: 'plans' | 'entries' | 'vocab', mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode)
        const req = run(t.objectStore(store))
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
        t.oncomplete = () => db.close()
      })
  )
}

function txAll<T>(store: 'plans' | 'entries' | 'vocab', run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return tx(store, 'readwrite', run)
}

export function entryKey(kind: string, ref: number, n: number): string {
  return `${kind}:${ref}:${n}`
}

export const hifzStore = {
  async plans(): Promise<Plan[]> {
    if (typeof indexedDB === 'undefined') return []
    return (await txAll('plans', (s) => s.getAll())) ?? []
  },
  async putPlan(plan: Plan): Promise<void> {
    await txAll('plans', (s) => s.put(plan))
  },
  async deletePlan(id: string): Promise<void> {
    await txAll('plans', (s) => s.delete(id))
  },
  async entries(): Promise<Entry[]> {
    if (typeof indexedDB === 'undefined') return []
    return (await txAll('entries', (s) => s.getAll())) ?? []
  },
  async entriesFor(kind: string, ref: number): Promise<Entry[]> {
    const all = await this.entries()
    return all.filter((e) => e.kind === kind && e.ref === ref)
  },
  async putEntry(entry: Entry): Promise<void> {
    await txAll('entries', (s) => s.put(entry))
  },
  /** Rotation du vocabulaire — un objet par mot introduit, clé = forme bare. */
  async vocabEntries(): Promise<VocabEntry[]> {
    if (typeof indexedDB === 'undefined') return []
    return (await txAll('vocab', (s) => s.getAll())) ?? []
  },
  async putVocabEntry(entry: VocabEntry): Promise<void> {
    await txAll('vocab', (s) => s.put(entry))
  },
}
