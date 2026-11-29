import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = 'https://zenith-dusky-theta.vercel.app';
  return ['', '/about', '/help', '/privacy', '/terms'].map(path => ({
    url: `${origin}${path}`,
    lastModified: new Date('2026-11-28T00:00:00+05:30'),
    changeFrequency: path ? 'monthly' : 'weekly',
    priority: path ? 0.5 : 1,
  }));
}
