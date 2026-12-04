import { MetadataRoute } from 'next'

/**
 * The manifest that actually ships: Next.js serves this at /manifest.webmanifest
 * and injects <link rel="manifest"> automatically. `public/manifest.json` is a
 * static mirror of this file and is not referenced by the app.
 *
 * Installability notes (Chrome is the strictest):
 *  - Icons must be real files at their declared size. The dynamic /icon route
 *    returns a 512x512 PNG, so it cannot satisfy a "192x192" entry.
 *  - start_url must point at a route that exists and is not auth-gated,
 *    otherwise the installed app opens on a redirect to the sign-in screen.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Supertime',
    short_name: 'Supertime',
    description:
      'Monetize your existence. 30-second live video calls, paid 1:1 bookings and creator storefronts.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#ffffff',
    theme_color: '#111111',
    categories: ['social', 'business', 'lifestyle', 'entertainment'],
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/apple-touch-icon.png',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
    shortcuts: [
      {
        name: 'Supertalks',
        short_name: 'Supertalks',
        description: 'Start or join a spontaneous 30-second live call',
        url: '/supertalks',
        icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Dashboard',
        short_name: 'Dashboard',
        description: 'Your wallet, bookings and creator studio',
        url: '/dashboard',
        icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  }
}
