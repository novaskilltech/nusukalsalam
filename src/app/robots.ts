import { MetadataRoute } from 'next';
import { BRAND_SITE_URL } from '@/lib/config/brand';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: [
        '/',
        '/qui-sommes-nous',
        '/contact',
        '/inscription',
        '/guides',
        '/cgv',
        '/legal',
        '/privacy',
        '/login',
      ],
      disallow: ['/backoffice', '/dashboard', '/api', '/shared'],
    },
    sitemap: `${BRAND_SITE_URL}/sitemap.xml`,
  };
}
