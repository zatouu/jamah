import { afterEach, describe, expect, it, vi } from 'vitest'
import { works, type WorkDef } from '@/content/works'
import {
  fetchWorkVisibilityOverrides,
  getVisibleWorks,
  isWorkVisibleNow,
  resolveWorkVisibility,
} from './works-visibility'

const jsonResponse = (data: unknown) => new Response(JSON.stringify({ data }), {
  status: 200,
  headers: { 'content-type': 'application/json' },
})

function mockCmsRows(rows: unknown) {
  vi.stubEnv('CMS_URL', 'https://cms.test')
  const fetchMock = vi.fn().mockResolvedValue(jsonResponse(rows))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('resolveWorkVisibility', () => {
  it('une surcharge false masque un ouvrage visible dans git', () => {
    expect(resolveWorkVisibility('ouvrage', undefined, { ouvrage: false })).toBe(false)
    expect(resolveWorkVisibility('ouvrage', true, { ouvrage: false })).toBe(false)
  })

  it('une surcharge true rend visible un ouvrage masqué dans git', () => {
    expect(resolveWorkVisibility('ouvrage', false, { ouvrage: true })).toBe(true)
  })

  it('un slug absent des surcharges conserve le drapeau git', () => {
    expect(resolveWorkVisibility('ouvrage', false, { autre: true })).toBe(false)
    expect(resolveWorkVisibility('ouvrage', undefined, { autre: false })).toBe(true)
    expect(resolveWorkVisibility('ouvrage', true, {})).toBe(true)
  })

  it('des surcharges indisponibles (null) conservent le drapeau git', () => {
    expect(resolveWorkVisibility('ouvrage', false, null)).toBe(false)
    expect(resolveWorkVisibility('ouvrage', undefined, null)).toBe(true)
    expect(resolveWorkVisibility('ouvrage', true, null)).toBe(true)
  })
})

describe('fetchWorkVisibilityOverrides', () => {
  it('lit toutes les lignes de la collection, sans filtre de statut published', async () => {
    const fetchMock = mockCmsRows([
      { slug: 'ouvrage-visible', visible: true },
      { slug: 'ouvrage-masque', visible: false },
    ])

    await expect(fetchWorkVisibilityOverrides()).resolves.toEqual({
      'ouvrage-visible': true,
      'ouvrage-masque': false,
    })

    expect(fetchMock).toHaveBeenCalledOnce()
    const [url] = fetchMock.mock.calls[0] as [URL, RequestInit]
    expect(url.pathname).toBe('/items/ouvrages_visibilite')
    expect(url.searchParams.get('fields')).toBe('slug,visible')
    expect(url.searchParams.get('filter[status][_eq]')).toBeNull()
  })

  it('ignore les lignes incomplètes sans invalider les autres', async () => {
    mockCmsRows([
      { slug: 'valide', visible: false },
      { slug: 'sans-visibilite', visible: null },
      { slug: '  ', visible: true },
      { visible: true },
    ])
    await expect(fetchWorkVisibilityOverrides()).resolves.toEqual({ valide: false })
  })

  it('retourne null sans CMS configuré, sans appel réseau', async () => {
    vi.stubEnv('CMS_URL', '')
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchWorkVisibilityOverrides()).resolves.toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('retourne null si le CMS est injoignable', async () => {
    vi.stubEnv('CMS_URL', 'https://cms.test')
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await expect(fetchWorkVisibilityOverrides()).resolves.toBeNull()
  })
})

describe('visibilité effective des ouvrages', () => {
  it('le catalogue fusionné exclut un ouvrage git-visible masqué dans Directus', async () => {
    const [masque, temoin] = Object.values(works).filter((work) => work.published !== false)
    mockCmsRows([{ slug: masque.slug, visible: false }])
    const visible = await getVisibleWorks()
    expect(visible.some((work) => work.slug === masque.slug)).toBe(false)
    expect(visible.some((work) => work.slug === temoin.slug)).toBe(true)
  })

  it('la lecture fusionnée peut rendre visible un ouvrage git-masqué', async () => {
    mockCmsRows([{ slug: 'ouvrage-test', visible: true }])
    const meta = { work: 'Test', workAr: 'اختبار', author: '', translator: '', pages: 0, sections: [] }
    const work: WorkDef = {
      slug: 'ouvrage-test',
      meta,
      published: false,
      loadIndex: async () => ({ meta, pages: [] }),
      loadPage: async () => null,
    }
    await expect(isWorkVisibleNow(work)).resolves.toBe(true)
  })

  it('sans CMS, la visibilité effective reste celle du registre git', async () => {
    vi.stubEnv('CMS_URL', '')
    const visible = await getVisibleWorks()
    expect(visible.map((work) => work.slug)).toEqual(
      Object.values(works).filter((work) => work.published !== false).map((work) => work.slug),
    )
  })
})
