import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/focus/', '/dashboard', '/profile', '/history', '/settings', '/analytics', '/onboarding', '/invite/', '/blocker/blocked'],
    },
    sitemap: 'https://zenith-dusky-theta.vercel.app/sitemap.xml',
  };
}
