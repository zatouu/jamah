import { cmsItems } from '@/lib/cms'
import { works, type WorkDef } from '@/content/works'

/**
 * Visibilité des ouvrages de la liseuse : le registre git porte la valeur par défaut,
 * la collection Directus `ouvrages_visibilite` peut la surcharger dans les deux sens.
 *
 * La collection n'a volontairement pas de statut de workflow : le rôle Public doit lire
 * aussi les lignes masquées, sinon le site ne pourrait pas savoir qu'elles le sont.
 */

export type WorkVisibilityOverrides = Record<string, boolean>

type CmsWorkVisibility = {
  slug?: string | null
  visible?: boolean | null
}

/** Surcharges saisies dans Directus, ou null si le CMS est absent ou injoignable. */
export async function fetchWorkVisibilityOverrides(): Promise<WorkVisibilityOverrides | null> {
  let items: CmsWorkVisibility[] | null
  try {
    items = await cmsItems<CmsWorkVisibility>('ouvrages_visibilite', { fields: 'slug,visible' }, false)
  } catch {
    console.warn('[cms] visibilité des ouvrages indisponible, repli sur le registre git.')
    return null
  }
  if (!items) return null

  const overrides: WorkVisibilityOverrides = {}
  for (const item of items) {
    const slug = typeof item.slug === 'string' ? item.slug.trim() : ''
    if (!slug || typeof item.visible !== 'boolean') continue
    overrides[slug] = item.visible
  }
  return overrides
}

/** Règle de fusion : la ligne Directus du slug gagne ; à défaut, `published !== false` du registre git. */
export function resolveWorkVisibility(
  slug: string,
  gitPublished: boolean | undefined,
  overrides: WorkVisibilityOverrides | null,
): boolean {
  if (overrides && Object.hasOwn(overrides, slug)) return overrides[slug]
  return gitPublished !== false
}

/** Ouvrages à afficher dans le catalogue, après fusion git + Directus. */
export async function getVisibleWorks(): Promise<WorkDef[]> {
  const overrides = await fetchWorkVisibilityOverrides()
  return Object.values(works).filter((work) => resolveWorkVisibility(work.slug, work.published, overrides))
}

/** Visibilité effective d'un ouvrage, après fusion git + Directus. */
export async function isWorkVisibleNow(work: WorkDef): Promise<boolean> {
  const overrides = await fetchWorkVisibilityOverrides()
  return resolveWorkVisibility(work.slug, work.published, overrides)
}
