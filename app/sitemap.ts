import type { MetadataRoute } from 'next';
import { kv } from '@/app/lib/kv';
import { TEAM_MEMBERS } from './config';
import { getAllNotes } from './lib/notes';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://supertime.wtf';

// Cache generated sitemap for 1 hour so crawlers don't trigger kv.keys('owner:*') on every hit.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const currentDate = new Date();

  // Core public marketing & product routes
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${BASE_URL}`,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${BASE_URL}/supertalk`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.95,
    },
    {
      url: `${BASE_URL}/download`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/omegle-alternative`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.95,
    },
    {
      url: `${BASE_URL}/compare/omegle-alternatives`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/supertalks`,
      lastModified: currentDate,
      changeFrequency: 'hourly',
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/explore`,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/feed`,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 0.85,
    },
    {
      url: `${BASE_URL}/about`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/notes`,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 0.85,
    },
    {
      url: `${BASE_URL}/pricing`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/enterprise`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    {
      url: `${BASE_URL}/roadmap`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/protocol`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/terms`,
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
    {
      url: `${BASE_URL}/privacy`,
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
  ];

  // Dynamic creator profiles: seed with team members + any registered owners in KV
  const creatorUsernames = new Set<string>(
    TEAM_MEMBERS.map((m) => m.username.toLowerCase()).filter((u) => !u.includes(' '))
  );

  if (process.env.KV_URL) {
    try {
      const keys = await kv.keys('owner:*');
      for (const key of keys) {
        const username = key.replace('owner:', '').trim().toLowerCase();
        if (username && !username.includes(':') && !username.includes(' ')) {
          creatorUsernames.add(username);
        }
      }
    } catch (err) {
      console.warn('[Sitemap] Failed to scan KV owner keys, falling back to static roster:', err);
    }
  }

  const creatorRoutes: MetadataRoute.Sitemap = Array.from(creatorUsernames).map((username) => ({
    url: `${BASE_URL}/${username}`,
    lastModified: currentDate,
    changeFrequency: 'daily',
    priority: 0.85,
  }));

  const noteRoutes: MetadataRoute.Sitemap = getAllNotes().map((note) => ({
    url: `${BASE_URL}/notes/${note.slug}`,
    lastModified: new Date(note.date),
    changeFrequency: 'monthly',
    priority: 0.8,
  }));

  return [...staticRoutes, ...noteRoutes, ...creatorRoutes];
}
