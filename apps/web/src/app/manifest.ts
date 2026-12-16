import type { MetadataRoute } from 'next'

// PWA : installable sur l'écran d'accueil, rendu « app » plein écran.
// Le nom est la marque (neutre en langue) ; les contenus restent trilingues.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Jamah Sayroul Abad',
    short_name: 'Jamah',
    description: 'Coran, Sunna et héritage de la voie — lecture et recherche dans les sources.',
    lang: 'fr',
    dir: 'ltr',
    id: '/fr',
    start_url: '/fr?app=1',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#faf8f3',
    theme_color: '#0f3d2e',
    categories: ['education', 'books', 'reference'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
